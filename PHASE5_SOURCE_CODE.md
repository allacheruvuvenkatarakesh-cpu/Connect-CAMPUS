# Smart Campus LED Platform — Phase 5 Source Code

Every file that is **new or changed** in Phase 5, with its exact path, its purpose and its complete source. Files not listed are unchanged from Phases 1–4. Deleted: `backend/src/controllers/screens.controller.js` (replaced by screenController.js) and `frontend/src/pages/simulator/LedSimulatorPage.jsx` (replaced by LiveDisplayPage.jsx).

---

## Backend — configuration and models

### `backend/package.json`

**Purpose:** UPDATED. Version 0.5.0; migrate:phase5 script. No new runtime dependencies.

```json
{
  "name": "smart-campus-led-backend",
  "version": "0.5.0",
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
    "migrate:phase5": "node scripts/migrate-phase5.js"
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

**Purpose:** UPDATED. UPLOAD_DIR, MEDIA_URL_TTL_SECONDS, DISPLAY_ACK_TIMEOUT_MS, GATEWAY_ACK_TIMEOUT_MS, SEED_COLLEGE_NAME.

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
```

### `backend/src/config/env.js`

**Purpose:** UPDATED. Upload folder, media URL lifetime, display/gateway acknowledgement timeouts.

```javascript
import 'dotenv/config';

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

**Purpose:** UPDATED. Delivery state gateway_received (was sent_to_gateway); screen types, connection types, orientations, display statuses, fonts, transitions, templates, media purposes.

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
]);

export const RECURRENCE_TYPES = Object.freeze(['none', 'daily', 'weekly']);

export const HEX_COLOR_REGEX = /^#(?:[0-9a-fA-F]{3}){1,2}$/;
export const TIME_HHMM_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/;
export const DATE_YMD_REGEX = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
```

### `backend/src/models/Screen.js`

**Purpose:** UPDATED. slug, screenType, orientation, displayStatus, pixel pitch, controller.connectionType, display key (hashed), disconnect/content-update times; hardware/simulated consistency rules.

```javascript
import mongoose from 'mongoose';
import {
  CONNECTION_STATUS,
  CONNECTION_TYPES,
  CONTROLLER_BRANDS,
  CONTROLLER_PROTOCOLS,
  DISPLAY_STATUSES,
  INTEGRATION_MODES,
  ORIENTATIONS,
  SCREEN_TYPES,
} from '../config/constants.js';
import { SLUG_REGEX, slugify } from '../services/displayPolicy.js';
import { softDeletePlugin } from './plugins/softDelete.js';

const { Schema } = mongoose;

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

### `backend/src/models/DisplayContent.js`

**Purpose:** NEW. Approved content snapshot per screen — the only thing display pages show.

```javascript
import mongoose from 'mongoose';
import { CONTENT_TYPES, DISPLAY_CONTENT_STATUSES, PRIORITIES, TEMPLATES } from '../config/constants.js';

const { Schema } = mongoose;

/**
 * What one screen should display for one approved announcement.
 * Created only by the publishing service (LED Operator / Super Admin) from an APPROVED
 * announcement. `snapshot` freezes the approved content at publish time, so what screens show is
 * exactly what the Principal approved.
 *
 * status: active → superseded (re-published) | removed (operator stopped it) | expired (window ended)
 * The live display page builds its playlist from `active` items (see displayPolicy.buildPlaylist).
 */
const snapshotSchema = new Schema(
  {
    title: { type: String, required: true },
    category: { type: String, required: true },
    priority: { type: String, enum: PRIORITIES, default: 'normal' },
    isEmergency: { type: Boolean, default: false },
    contentType: { type: String, enum: CONTENT_TYPES, required: true },
    text: { type: String, default: '' },
    media: {
      id: { type: Schema.Types.ObjectId, ref: 'Media', default: null },
      kind: { type: String, enum: ['image', 'video', null], default: null },
      mimeType: { type: String, default: null },
    },
    template: { type: String, enum: TEMPLATES, default: 'none' },
    displaySettings: { type: Schema.Types.Mixed, default: {} },
  },
  { _id: false },
);

const displayContentSchema = new Schema(
  {
    announcement: { type: Schema.Types.ObjectId, ref: 'Announcement', required: true },
    screen: { type: Schema.Types.ObjectId, ref: 'Screen', required: true },
    snapshot: { type: snapshotSchema, required: true },
    startAt: { type: Date, default: null },
    endAt: { type: Date, default: null },
    status: { type: String, enum: DISPLAY_CONTENT_STATUSES, default: 'active' },
    isSimulated: { type: Boolean, required: true },
    publishedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    publishedAt: { type: Date, required: true, default: Date.now },
    lastAttemptId: { type: String, default: null },
    lastPublishingLog: { type: Schema.Types.ObjectId, ref: 'PublishingLog', default: null },
    removedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    removedAt: { type: Date, default: null },
    endedAt: { type: Date, default: null },
  },
  { timestamps: true },
);

displayContentSchema.index({ screen: 1, status: 1, startAt: 1, endAt: 1 });
displayContentSchema.index({ announcement: 1, status: 1 });
// At most one ACTIVE copy of an announcement per screen.
displayContentSchema.index(
  { announcement: 1, screen: 1 },
  { unique: true, partialFilterExpression: { status: 'active' } },
);
displayContentSchema.index({ 'snapshot.media.id': 1, status: 1 });

displayContentSchema.pre('validate', function validateContent() {
  const media = this.snapshot?.contentType === 'image' || this.snapshot?.contentType === 'video';
  if (media && !this.snapshot?.media?.id) this.invalidate('snapshot.media', 'Media is required for image/video content');
  if (!media && !this.snapshot?.text) this.invalidate('snapshot.text', 'Text is required for text content');
  if (this.startAt && this.endAt && this.endAt <= this.startAt) this.invalidate('endAt', 'endAt must be after startAt');
});

export const DisplayContent = mongoose.models.DisplayContent || mongoose.model('DisplayContent', displayContentSchema);
```

### `backend/src/models/PublishingLog.js`

**Purpose:** UPDATED. displayContent link, title snapshot, indexes.

```javascript
import mongoose from 'mongoose';
import { DELIVERY_STATE_VALUES, DELIVERY_STATES } from '../config/constants.js';

const { Schema } = mongoose;

/**
 * One document per (announcement × screen) publish attempt.
 * `state` only advances on evidence: e.g. "accepted_by_controller" requires an adapter-reported
 * acknowledgement, and "display_confirmed" requires a controller that supports confirmation.
 * Unlike other logs, state transitions are appended to `stateHistory` (the doc itself is updated).
 */
const stateEntrySchema = new Schema(
  {
    state: { type: String, enum: DELIVERY_STATE_VALUES, required: true },
    at: { type: Date, required: true, default: Date.now },
    detail: { type: String, maxlength: 500, default: '' },
  },
  { _id: false },
);

const publishingLogSchema = new Schema(
  {
    attemptId: { type: String, required: true }, // idempotency key shared with the gateway
    announcement: { type: Schema.Types.ObjectId, ref: 'Announcement', required: true },
    screen: { type: Schema.Types.ObjectId, ref: 'Screen', required: true },
    gateway: { type: Schema.Types.ObjectId, ref: 'Gateway', default: null },
    initiatedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null }, // null = scheduler
    trigger: { type: String, enum: ['manual', 'schedule', 'emergency', 'retry'], default: 'manual' },
    isSimulated: { type: Boolean, required: true },
    displayContent: { type: Schema.Types.ObjectId, ref: 'DisplayContent', default: null },
    announcementTitle: { type: String, maxlength: 150, default: '' }, // snapshot for history
    adapter: { type: String, maxlength: 40, default: '' },
    state: { type: String, enum: DELIVERY_STATE_VALUES, default: DELIVERY_STATES.QUEUED },
    stateHistory: { type: [stateEntrySchema], default: () => [{ state: DELIVERY_STATES.QUEUED, at: new Date() }] },
    retryCount: { type: Number, default: 0, min: 0 },
    nextRetryAt: { type: Date, default: null },
    errorCode: { type: String, maxlength: 60, default: '' },
    errorMessage: { type: String, maxlength: 1000, default: '' },
    // Sanitized response summary from the adapter (never raw credentials).
    controllerResponse: { type: Schema.Types.Mixed, default: null },
  },
  { timestamps: true },
);

publishingLogSchema.index({ attemptId: 1, screen: 1 }, { unique: true });
publishingLogSchema.index({ screen: 1, createdAt: -1 });
publishingLogSchema.index({ announcement: 1, createdAt: -1 });
publishingLogSchema.index({ state: 1, nextRetryAt: 1 });
publishingLogSchema.index({ gateway: 1, state: 1 });
publishingLogSchema.index({ createdAt: -1 });

publishingLogSchema.methods.transition = function transition(state, detail = '') {
  if (!DELIVERY_STATE_VALUES.includes(state)) throw new Error(`Unknown delivery state "${state}"`);
  this.state = state;
  this.stateHistory.push({ state, at: new Date(), detail });
  return this;
};

export const PublishingLog = mongoose.models.PublishingLog || mongoose.model('PublishingLog', publishingLogSchema);
```

### `backend/src/models/Gateway.js`

**Purpose:** UPDATED. connectedAt, lastDisconnectAt.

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

### `backend/src/models/Media.js`

**Purpose:** UPDATED. 50 MB video limit, purpose (announcement/logo).

```javascript
import mongoose from 'mongoose';
import { ALLOWED_MEDIA_MIME, MEDIA_KINDS, MEDIA_PURPOSES } from '../config/constants.js';
import { softDeletePlugin } from './plugins/softDelete.js';

const { Schema } = mongoose;

export const MAX_IMAGE_BYTES = 10 * 1024 * 1024; // 10 MB
export const MAX_VIDEO_BYTES = 50 * 1024 * 1024; // 50 MB (uploaded in one request)

const mediaSchema = new Schema(
  {
    originalName: { type: String, required: true, trim: true, maxlength: 255 },
    // Server-generated random file name; never derived from user input.
    storedName: { type: String, required: true, match: [/^[a-f0-9]{32}\.[a-z0-9]{2,5}$/, 'Invalid stored name'] },
    mimeType: {
      type: String,
      required: true,
      enum: { values: Object.keys(ALLOWED_MEDIA_MIME), message: 'File type "{VALUE}" is not allowed' },
    },
    kind: { type: String, enum: MEDIA_KINDS, required: true },
    sizeBytes: { type: Number, required: true, min: 1 },
    checksumSha256: { type: String, required: true, match: /^[a-f0-9]{64}$/ },
    width: { type: Number, min: 1, default: null },
    height: { type: Number, min: 1, default: null },
    durationSeconds: { type: Number, min: 0, default: null },
    storage: {
      provider: { type: String, enum: ['local', 's3', 'cloudinary'], default: 'local' },
      // Private path/key — never exposed directly to clients.
      key: { type: String, required: true, select: false },
    },
    visibility: { type: String, enum: ['private', 'internal'], default: 'internal' },
    purpose: { type: String, enum: MEDIA_PURPOSES, default: 'announcement' },
    uploadedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    department: { type: Schema.Types.ObjectId, ref: 'Department', default: null },
  },
  { timestamps: true },
);

mediaSchema.index({ storedName: 1 }, { unique: true });
mediaSchema.index({ uploadedBy: 1, createdAt: -1 });
mediaSchema.index({ checksumSha256: 1 });

mediaSchema.pre('validate', function enforceKindAndSize() {
  const expectedKind = ALLOWED_MEDIA_MIME[this.mimeType];
  if (expectedKind && this.kind !== expectedKind) {
    this.invalidate('kind', `kind must be "${expectedKind}" for ${this.mimeType}`);
  }
  const limit = this.kind === 'video' ? MAX_VIDEO_BYTES : MAX_IMAGE_BYTES;
  if (this.sizeBytes > limit) {
    this.invalidate('sizeBytes', `File exceeds the ${Math.round(limit / 1024 / 1024)} MB limit for ${this.kind}`);
  }
});

mediaSchema.plugin(softDeletePlugin);

export const Media = mongoose.models.Media || mongoose.model('Media', mediaSchema);
```

### `backend/src/models/Campus.js`

**Purpose:** UPDATED. displayName and logo for display branding.

```javascript
import mongoose from 'mongoose';
import { isValidTimezone } from '../config/env.js';
import { softDeletePlugin } from './plugins/softDelete.js';

const { Schema } = mongoose;

const campusSchema = new Schema(
  {
    name: { type: String, required: true, trim: true, minlength: 2, maxlength: 150 },
    code: { type: String, required: true, trim: true, uppercase: true, match: [/^[A-Z0-9_-]{2,20}$/, 'Invalid campus code'] },
    address: { type: String, trim: true, maxlength: 300, default: '' },
    timezone: {
      type: String,
      required: true,
      default: 'Asia/Kolkata',
      validate: { validator: isValidTimezone, message: (p) => `"${p.value}" is not a valid IANA timezone` },
    },
    isActive: { type: Boolean, default: true },
    // Phase 5 branding shown on display pages
    displayName: { type: String, trim: true, maxlength: 120, default: '' },
    logo: { type: Schema.Types.ObjectId, ref: 'Media', default: null },
  },
  { timestamps: true },
);

campusSchema.index({ code: 1 }, { unique: true, partialFilterExpression: { isDeleted: false } });
campusSchema.plugin(softDeletePlugin);

export const Campus = mongoose.models.Campus || mongoose.model('Campus', campusSchema);
```

### `backend/src/models/Announcement.js`

**Purpose:** UPDATED. template; fontFamily, transition, showLogo, logoPosition, mediaFit display settings.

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

**Purpose:** UPDATED. Exports DisplayContent.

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
```

### `backend/src/utils/sanitize.js`

**Purpose:** UPDATED. Leaves raw upload buffers untouched.

```javascript
/**
 * Input sanitisation for user-entered text.
 * The frontend renders text with React (which escapes HTML), and LED controllers display plain
 * text, so markup has no legitimate use here: tags are removed rather than escaped.
 */

// Control characters, zero-width characters, line/paragraph separators and BOM.
// Built from ASCII escapes so the source file contains no invisible characters.
const CONTROL_CHARS = new RegExp('[\\u0000-\\u0008\\u000B\\u000C\\u000E-\\u001F\\u007F\\u200B-\\u200F\\u2028\\u2029\\uFEFF]', 'g');
const TAGS = /<\/?[a-z!][^>]*>/gi;

/** Multi-line text: strip tags and control characters, normalise newlines, trim. */
export function sanitizeText(value) {
  if (typeof value !== 'string') return value;
  return value
    .replace(/\r\n?/g, '\n')
    .replace(TAGS, '')
    .replace(CONTROL_CHARS, '')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/** Single-line text (titles): as above, plus newlines and repeated spaces collapsed. */
export function sanitizeLine(value) {
  if (typeof value !== 'string') return value;
  return sanitizeText(value).replace(/\s+/g, ' ');
}

/** Escape a user string for use inside a RegExp (search boxes). */
export function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Remove MongoDB operator keys ("$where", "$gt") and dotted keys from any object, recursively.
 * Prevents NoSQL operator injection through JSON bodies or query strings.
 */
export function stripMongoOperators(input) {
  if (Array.isArray(input)) return input.map(stripMongoOperators);
  if (input && typeof input === 'object' && !(input instanceof Date) && !Buffer.isBuffer(input)) {
    const out = {};
    for (const [k, v] of Object.entries(input)) {
      if (k.startsWith('$') || k.includes('.')) continue;
      out[k] = stripMongoOperators(v);
    }
    return out;
  }
  return input;
}
```

---

## Backend — display engine, publishing and gateways

### `backend/src/services/displayPolicy.js`

**Purpose:** NEW. Pure rules: playlist, delivery transitions/labels, publish target checks, media type sniffing, slugs, template presets.

```javascript
/**
 * Pure display-engine rules — no database, no I/O, fully unit-tested
 * (tests/displayPolicy.test.js).
 */
import { DELIVERY_STATES as D, PRIORITY_WEIGHT } from '../config/constants.js';
import { ApiError } from '../utils/ApiError.js';

const idOf = (v) => String(v?._id ?? v);

// ------------------------------------------------------------------ playlist

/**
 * Decide what a screen shows at `now`.
 *  - only `active` items whose window contains now are playing
 *  - if ANY emergency item is playing, ONLY emergencies play (override)
 *  - order: emergency first, then priority (high → low), then most recently published
 *  - `upcoming`: active items starting within `lookaheadMs` (sent to displays so they can
 *    switch exactly on time even if the network drops)
 */
export function buildPlaylist(items, now = new Date(), { lookaheadMs = 24 * 3600 * 1000 } = {}) {
  const t = now.getTime();
  const inWindow = (c) => (!c.startAt || new Date(c.startAt).getTime() <= t) && (!c.endAt || new Date(c.endAt).getTime() > t);
  const active = items.filter((c) => c.status === 'active');
  const playing = active.filter(inWindow);
  const emergencies = playing.filter((c) => c.snapshot?.isEmergency);
  const order = (a, b) =>
    Number(Boolean(b.snapshot?.isEmergency)) - Number(Boolean(a.snapshot?.isEmergency)) ||
    (PRIORITY_WEIGHT[b.snapshot?.priority] || 0) - (PRIORITY_WEIGHT[a.snapshot?.priority] || 0) ||
    new Date(b.publishedAt || 0) - new Date(a.publishedAt || 0);
  const nowPlaying = (emergencies.length ? emergencies : playing).sort(order);
  const upcoming = active
    .filter((c) => c.startAt && new Date(c.startAt).getTime() > t && new Date(c.startAt).getTime() - t <= lookaheadMs)
    .sort((a, b) => new Date(a.startAt) - new Date(b.startAt));
  return { nowPlaying, upcoming, emergencyOverride: emergencies.length > 0 };
}

// ------------------------------------------------------------------ delivery states

const RANK = { [D.QUEUED]: 0, [D.GATEWAY_RECEIVED]: 1, [D.ACCEPTED_BY_CONTROLLER]: 2, [D.DISPLAY_CONFIRMED]: 3 };

/**
 * Delivery states only move forward, and only on evidence.
 *  - progress: queued → gateway_received → accepted_by_controller → display_confirmed
 *  - `unknown` (no acknowledgement in time) may later be resolved by a late acknowledgement
 *  - `failed` and `display_confirmed` are final for that attempt (retry = a new attempt)
 */
export function canAdvanceDelivery(from, to) {
  if (from === to) return false;
  if (from === D.FAILED || from === D.DISPLAY_CONFIRMED) return false;
  if (to === D.FAILED) return true;
  if (to === D.UNKNOWN) return from !== D.UNKNOWN;
  if (!(to in RANK)) return false;
  if (from === D.UNKNOWN) return RANK[to] >= RANK[D.GATEWAY_RECEIVED];
  return RANK[to] > RANK[from];
}

/** Human label used by API and UI. A simulated delivery is always labelled as simulated. */
export function deliveryLabel(state, isSimulated) {
  const base = {
    [D.QUEUED]: 'Queued',
    [D.GATEWAY_RECEIVED]: 'Gateway received',
    [D.ACCEPTED_BY_CONTROLLER]: 'Controller accepted',
    [D.DISPLAY_CONFIRMED]: 'Display confirmed',
    [D.FAILED]: 'Failed',
    [D.UNKNOWN]: 'Unknown',
  }[state] || state;
  return isSimulated ? `${base} (simulated)` : base;
}

// ------------------------------------------------------------------ publishing rules

/** Screens an approved announcement may be published to: only those the Principal approved. */
export function publishTargetsDenial(ann, screenIds) {
  if (!Array.isArray(screenIds) || screenIds.length === 0) {
    return new ApiError(400, 'VALIDATION_ERROR', 'Select at least one screen', [{ field: 'screenIds', message: 'Select at least one screen' }]);
  }
  const approved = new Set((ann.targetScreens || []).map(idOf));
  const outside = screenIds.map(String).filter((id) => !approved.has(id));
  if (outside.length) {
    return new ApiError(409, 'SCREEN_NOT_APPROVED', 'Only screens that were approved for this announcement can be selected', [
      { field: 'screenIds', message: `Not approved for this announcement: ${outside.length} screen(s)` },
    ]);
  }
  return null;
}

/** A screen must be active (not under maintenance / disabled) to receive content. */
export function screenPublishDenial(screen) {
  if (!screen || screen.isActive === false) return ApiError.notFound('Screen not found');
  if (screen.displayStatus && screen.displayStatus !== 'active') {
    return new ApiError(409, 'SCREEN_UNAVAILABLE', `${screen.name} is ${screen.displayStatus}; content cannot be published to it`);
  }
  return null;
}

/** Media type must match the content type of the announcement. */
export function mediaMatchesContent(contentType, media) {
  if (contentType === 'image') return media?.kind === 'image';
  if (contentType === 'video') return media?.kind === 'video';
  return true;
}

// ------------------------------------------------------------------ media validation

/**
 * Identify a file by its first bytes ("magic numbers"), ignoring the claimed name and type.
 * Returns the real MIME type or null. Executables, scripts, SVG/HTML etc. return null.
 */
export function sniffMediaType(buf) {
  if (!buf || buf.length < 12) return null;
  const b = (i) => buf[i];
  const ascii = (start, len) => buf.subarray(start, start + len).toString('latin1');
  if (b(0) === 0x89 && ascii(1, 3) === 'PNG' && b(4) === 0x0d && b(5) === 0x0a) return 'image/png';
  if (b(0) === 0xff && b(1) === 0xd8 && b(2) === 0xff) return 'image/jpeg';
  if (ascii(0, 6) === 'GIF87a' || ascii(0, 6) === 'GIF89a') return 'image/gif';
  if (ascii(0, 4) === 'RIFF' && ascii(8, 4) === 'WEBP') return 'image/webp';
  if (ascii(4, 4) === 'ftyp') {
    const brand = ascii(8, 4);
    if (['isom', 'iso2', 'mp41', 'mp42', 'avc1', 'M4V ', 'dash', 'iso5', 'iso6', 'mmp4'].includes(brand)) return 'video/mp4';
    return null; // e.g. QuickTime/HEIC — not allowed
  }
  if (b(0) === 0x1a && b(1) === 0x45 && b(2) === 0xdf && b(3) === 0xa3) return 'video/webm';
  return null;
}

// ------------------------------------------------------------------ identifiers

/** URL slug for /display/<slug>: lowercase letters, digits and hyphens. */
export function slugify(value) {
  return String(value || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
}

export const SLUG_REGEX = /^[a-z0-9](?:[a-z0-9-]{0,38}[a-z0-9])?$/;

// ------------------------------------------------------------------ templates

/**
 * Announcement templates = display presets (colours, font, header label). The display engine
 * applies them; explicit displaySettings on the announcement override the preset.
 */
export const TEMPLATE_PRESETS = Object.freeze({
  none: {},
  exam_notice: { label: 'EXAMINATION', textColor: '#FFFFFF', backgroundColor: '#0B1F4B', accent: '#FFD400', fontFamily: 'sans' },
  holiday: { label: 'HOLIDAY', textColor: '#14532D', backgroundColor: '#ECFDF5', accent: '#16A34A', fontFamily: 'rounded' },
  event: { label: 'COLLEGE EVENT', textColor: '#FFFFFF', backgroundColor: '#4C1D95', accent: '#F0ABFC', fontFamily: 'rounded' },
  placement: { label: 'PLACEMENTS', textColor: '#FFFFFF', backgroundColor: '#064E3B', accent: '#34D399', fontFamily: 'sans' },
  department_notice: { label: 'DEPARTMENT NOTICE', textColor: '#0B1F4B', backgroundColor: '#F1F5F9', accent: '#2A4A8F', fontFamily: 'serif' },
  emergency_alert: { label: 'EMERGENCY', textColor: '#FFFFFF', backgroundColor: '#B91C1C', accent: '#FDE047', fontFamily: 'condensed' },
});
```

### `backend/src/services/displayService.js`

**Purpose:** NEW. /display Socket.IO namespace, public feed, push with acknowledgements, branding, display keys.

```javascript
import crypto from 'node:crypto';
import mongoose from 'mongoose';
import { env } from '../config/env.js';
import { Campus, DisplayContent, Screen } from '../models/index.js';
import { emitToMonitors } from '../socket/index.js';
import { ApiError } from '../utils/ApiError.js';
import { recordAudit } from './auditService.js';
import { TEMPLATE_PRESETS, buildPlaylist } from './displayPolicy.js';
import { signMediaUrl } from './mediaService.js';

/**
 * DISPLAY SERVICE — the simulated LED receivers.
 * Live display pages (/display/<slug>) connect to the Socket.IO namespace "/display".
 * They are BROWSER SIMULATIONS: a successful render there is reported as
 * "display confirmed (simulated)", never as a physical LED update.
 */

let displayNs = null;
const receivers = new Map(); // screenId → Set<socketId>  (per server process)

export const screenRoom = (id) => `screen:${String(id)}`;
export const hashKey = (key) => crypto.createHash('sha256').update(String(key)).digest('hex');

export function receiverCount(screenId) {
  return receivers.get(String(screenId))?.size || 0;
}

/** Find a screen by slug ("main-gate") or by id. */
export async function findScreenByIdent(ident, { withKey = false } = {}) {
  const value = String(ident || '').trim().toLowerCase();
  if (!value) return null;
  const filter = mongoose.isValidObjectId(value) && /^[a-f0-9]{24}$/.test(value) ? { _id: value } : { slug: value };
  const q = Screen.findOne({ ...filter, isActive: true }).populate({ path: 'campus', select: 'name timezone displayName logo' });
  if (withKey) q.select('+displayKeyHash');
  return q;
}

function keyMatches(screen, key) {
  if (!screen.displayKeyHash) return true; // no key configured for this screen
  if (typeof key !== 'string' || !key) return false;
  const a = Buffer.from(screen.displayKeyHash);
  const b = Buffer.from(hashKey(key));
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

// ------------------------------------------------------------------ feed

/** Signed media URL that stays valid until the content ends (max 7 days). */
function mediaUrlFor(content) {
  const id = content.snapshot?.media?.id;
  if (!id) return null;
  const until = content.endAt ? new Date(content.endAt).getTime() + 3600e3 : Date.now() + 24 * 3600e3;
  const ttl = Math.min(7 * 24 * 3600, Math.max(300, Math.floor((until - Date.now()) / 1000)));
  return signMediaUrl(id, ttl);
}

/** The payload a display renders for one content item (template preset + approved settings). */
export function toDisplayItem(c) {
  const preset = TEMPLATE_PRESETS[c.snapshot?.template] || {};
  const ds = c.snapshot?.displaySettings || {};
  return {
    id: String(c._id),
    announcementId: String(c.announcement?._id ?? c.announcement),
    title: c.snapshot.title,
    category: c.snapshot.category,
    priority: c.snapshot.priority,
    isEmergency: Boolean(c.snapshot.isEmergency),
    contentType: c.snapshot.contentType,
    text: c.snapshot.text,
    media: c.snapshot.media?.id ? { kind: c.snapshot.media.kind, mimeType: c.snapshot.media.mimeType, url: mediaUrlFor(c) } : null,
    template: c.snapshot.template || 'none',
    templateLabel: preset.label || null,
    templateAccent: preset.accent || null,
    displaySettings: {
      ...(preset.textColor ? { textColor: preset.textColor, backgroundColor: preset.backgroundColor, fontFamily: preset.fontFamily } : {}),
      ...ds, // the approved settings win over the template preset
    },
    startAt: c.startAt,
    endAt: c.endAt,
    publishedAt: c.publishedAt,
  };
}

export async function getBranding() {
  const campus = await Campus.findOne({ isActive: true }).sort({ createdAt: 1 }).select('name displayName logo').lean();
  if (!campus) return { collegeName: '', logoUrl: null };
  return {
    collegeName: campus.displayName || campus.name,
    logoUrl: campus.logo ? signMediaUrl(campus.logo, 24 * 3600) : null,
  };
}

/** Everything a live display page needs. Public data only (approved & published content). */
export async function getDisplayFeed(screen, now = new Date()) {
  const items = await DisplayContent.find({ screen: screen._id, status: 'active' }).lean();
  const { nowPlaying, upcoming, emergencyOverride } = buildPlaylist(items, now);
  return {
    mode: 'simulation',
    screen: {
      id: String(screen._id),
      name: screen.name,
      code: screen.code,
      slug: screen.slug,
      screenType: screen.screenType,
      orientation: screen.orientation,
      dimensions: screen.dimensions,
      integrationMode: screen.integrationMode,
      isDemo: screen.isDemo,
      displayStatus: screen.displayStatus,
      building: screen.building,
      location: screen.location,
      timezone: screen.campus?.timezone || env.collegeTimezone,
    },
    branding: await getBranding(),
    // All active items (the page re-evaluates the windows every second, so scheduled content
    // starts and stops on time even while offline).
    playlist: [...nowPlaying, ...upcoming].map(toDisplayItem),
    nowPlayingIds: nowPlaying.map((c) => String(c._id)),
    emergencyOverride,
    serverTime: now.toISOString(),
  };
}

export async function getPublicFeed(ident, key) {
  const screen = await findScreenByIdent(ident, { withKey: true });
  if (!screen || !keyMatches(screen, key)) throw ApiError.notFound('Display not found');
  return getDisplayFeed(screen);
}

// ------------------------------------------------------------------ live receivers (Socket.IO)

async function markReceiver(screenId, online) {
  const now = new Date();
  const update = online ? { lastHeartbeatAt: now } : { lastDisconnectAt: now };
  // Only SIMULATED screens take connectivity from the browser receiver; hardware screens
  // get it from their gateway.
  await Screen.updateOne({ _id: screenId, integrationMode: 'simulated' }, { $set: update });
}

export function registerDisplayNamespace(io) {
  displayNs = io.of('/display');

  displayNs.use(async (socket, next) => {
    try {
      const { screen: ident, key } = socket.handshake.auth || {};
      const screen = await findScreenByIdent(ident, { withKey: true });
      if (!screen || !keyMatches(screen, key)) {
        const err = new Error('Display not found');
        err.data = { code: 'DISPLAY_NOT_FOUND' };
        return next(err);
      }
      socket.data.screenId = String(screen._id);
      socket.data.simulated = screen.integrationMode === 'simulated';
      return next();
    } catch {
      const err = new Error('Display error');
      err.data = { code: 'DISPLAY_ERROR' };
      return next(err);
    }
  });

  displayNs.on('connection', async (socket) => {
    const { screenId } = socket.data;
    socket.join(screenRoom(screenId));
    if (!receivers.has(screenId)) receivers.set(screenId, new Set());
    const set = receivers.get(screenId);
    const first = set.size === 0;
    set.add(socket.id);

    await markReceiver(screenId, true).catch(() => {});
    if (first) emitToMonitors('screen:online', { screenId, receivers: set.size, source: 'simulated-receiver', at: new Date().toISOString() });

    try {
      const screen = await findScreenByIdent(screenId);
      if (screen) socket.emit('display:sync', await getDisplayFeed(screen));
    } catch {
      // the page will retry over REST
    }

    socket.on('display:heartbeat', () => {
      markReceiver(screenId, true).catch(() => {});
    });

    socket.on('disconnect', async () => {
      set.delete(socket.id);
      if (set.size === 0) {
        receivers.delete(screenId);
        await markReceiver(screenId, false).catch(() => {});
        emitToMonitors('screen:offline', { screenId, source: 'simulated-receiver', at: new Date().toISOString() });
      }
    });
  });

  return displayNs;
}

/**
 * Send one content item to every open display page of a screen and collect acknowledgements.
 * Resolves { receivers, acks } — acks are what the pages reported after rendering.
 */
export function pushToScreen(screenId, item, timeoutMs = env.displayAckTimeoutMs) {
  const count = receiverCount(screenId);
  if (!displayNs || count === 0) return Promise.resolve({ receivers: 0, acks: [] });
  return new Promise((resolve) => {
    displayNs
      .to(screenRoom(screenId))
      .timeout(timeoutMs)
      .emit('display:content', item, (err, responses) => {
        resolve({ receivers: count, acks: Array.isArray(responses) ? responses : [], timedOut: Boolean(err) });
      });
  });
}

/** Re-send the full feed to every open display page of these screens (after remove/expire/schedule). */
export async function refreshScreens(screenIds) {
  if (!displayNs) return;
  const unique = [...new Set(screenIds.map(String))];
  for (const id of unique) {
    if (!receiverCount(id)) continue;
    const screen = await findScreenByIdent(id);
    if (screen) displayNs.to(screenRoom(id)).emit('display:sync', await getDisplayFeed(screen));
  }
}

// ------------------------------------------------------------------ branding & keys

export async function updateBranding(user, { collegeName, logoMediaId }, req) {
  const campus = await Campus.findOne({ isActive: true }).sort({ createdAt: 1 });
  if (!campus) throw ApiError.notFound('No campus configured');
  if (collegeName !== undefined) campus.displayName = collegeName;
  if (logoMediaId !== undefined) campus.logo = logoMediaId;
  await campus.save();
  await recordAudit(req, { action: 'display.branding_update', entityType: 'Campus', entityId: campus._id, message: 'Updated display branding' });
  const ids = (await Screen.find({ isActive: true }).select('_id').lean()).map((s) => s._id);
  await refreshScreens(ids);
  return getBranding();
}

/** Generate (or replace) the key a display page must present. Returned ONCE. */
export async function issueDisplayKey(screenId) {
  const key = `dk_${crypto.randomBytes(18).toString('base64url')}`;
  const res = await Screen.updateOne({ _id: screenId }, { $set: { displayKeyHash: hashKey(key), displayKeyPrefix: key.slice(0, 7) } });
  if (!res.matchedCount) throw ApiError.notFound('Screen not found');
  // Existing pages without the new key are disconnected.
  if (displayNs) displayNs.in(screenRoom(screenId)).disconnectSockets(true);
  return key;
}

export async function clearDisplayKey(screenId) {
  await Screen.updateOne({ _id: screenId }, { $set: { displayKeyHash: null, displayKeyPrefix: null } });
}
```

### `backend/src/services/gatewayService.js`

**Purpose:** NEW. /gateway namespace and protocol, gateway registration/keys, heartbeats, delivery reports, disconnect handling.

```javascript
import crypto from 'node:crypto';
import { DELIVERY_STATE_VALUES } from '../config/constants.js';
import { env } from '../config/env.js';
import { Campus, Gateway, PublishingLog, Screen } from '../models/index.js';
import { emitToMonitors } from '../socket/index.js';
import { ApiError } from '../utils/ApiError.js';
import { recordAudit } from './auditService.js';
import { effectiveConnectionStatus } from './screenStatus.js';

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
 *   gateway → server  "gateway:heartbeat" { screens?: [{ screenId, reachable }] }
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
    note: gw.isSimulated
      ? 'In-process simulated gateway: delivers to browser display pages only.'
      : 'Physical gateway agent. Status is based on its own connection and heartbeats.',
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
export async function recordHeartbeat(gw, { screens = [], softwareVersion } = {}) {
  const now = new Date();
  await Gateway.updateOne({ _id: gw._id }, { $set: { lastHeartbeatAt: now, status: 'online', ...(softwareVersion ? { softwareVersion: String(softwareVersion).slice(0, 40) } : {}) } });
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

    socket.on('gateway:heartbeat', async (payload = {}, ack) => {
      const gw = await Gateway.findById(id);
      const res = gw ? await recordHeartbeat(gw, payload).catch(() => ({ ok: false })) : { ok: false };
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
        const updated = deliveryHandler ? await deliveryHandler(log, payload.state, String(payload.detail || '').slice(0, 300), payload.code) : null;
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
        if (r?.received === true) return resolve({ ok: true });
        if (r && r.received === false) return resolve({ ok: false, code: String(r.code || 'GATEWAY_REJECTED').slice(0, 60), message: String(r.message || 'Gateway rejected the content').slice(0, 300) });
        return resolve({ ok: false, code: err ? 'GATEWAY_TIMEOUT' : 'GATEWAY_NO_ACK', message: 'The gateway did not acknowledge in time', timedOut: true });
      });
  });
}

export function sendClearToGateway(gatewayId, payload) {
  if (gatewayNs && isGatewayConnected(gatewayId)) gatewayNs.to(gatewayRoom(gatewayId)).emit('gateway:clear', payload);
}
```

### `backend/src/services/controllerAdapter.js`

**Purpose:** NEW. Controller adapter interface; simulated adapter and gateway relay adapter (no invented hardware commands).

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
import { isGatewayConnected, sendClearToGateway, sendToGateway } from './gatewayService.js';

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
    if (res.ok) return [{ state: D.GATEWAY_RECEIVED, detail: 'Gateway acknowledged receipt' }];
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

**Purpose:** NEW. Publishing service: snapshots, per-screen delivery, atomic forward-only state machine, retry, removal, history, schedule activation.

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

export async function publishAnnouncement(user, { announcementId, screenIds }, req) {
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

  const screens = await Screen.find({ _id: { $in: screenIds } }).select(SCREEN_FIELDS).populate({ path: 'gateway', select: 'name isSimulated isActive' });
  if (screens.length !== new Set(screenIds.map(String)).size) throw ApiError.notFound('One or more screens were not found');
  for (const screen of screens) {
    const d = screenPublishDenial(screen);
    if (d) throw d;
  }

  const now = new Date();
  const attemptId = crypto.randomUUID();
  const snapshot = {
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
  };

  const jobs = [];
  for (const screen of screens) {
    await DisplayContent.updateMany(
      { announcement: ann._id, screen: screen._id, status: 'active' },
      { $set: { status: 'superseded', endedAt: now } },
    );
    const content = await DisplayContent.create({
      announcement: ann._id,
      screen: screen._id,
      snapshot,
      startAt: ann.startAt,
      endAt: ann.endAt,
      isSimulated: screen.integrationMode === 'simulated',
      publishedBy: user.id,
      publishedAt: now,
      lastAttemptId: attemptId,
    });
    const log = await PublishingLog.create({
      attemptId,
      announcement: ann._id,
      announcementTitle: ann.title,
      screen: screen._id,
      gateway: screen.gateway?._id ?? null,
      initiatedBy: user.id,
      trigger: ann.isEmergency ? 'emergency' : 'manual',
      isSimulated: screen.integrationMode === 'simulated',
      adapter: adapterFor(screen).name,
      displayContent: content._id,
    });
    content.lastPublishingLog = log._id;
    await content.save();
    jobs.push({ log, screen, content });
  }

  // Announcement becomes SCHEDULED (starts later) or PUBLISHED (live now).
  const wasPublished = ann.status === S.PUBLISHED;
  ann.status = ann.startAt && ann.startAt > now ? S.SCHEDULED : S.PUBLISHED;
  if (!ann.publishedAt) ann.publishedAt = now;
  ann.publishedBy = user.id;
  await ann.save();

  const results = await Promise.all(jobs.map(({ log, screen, content }) => deliver(log, screen, content)));
  const deliveries = results.map(deliveryDTO);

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
  const content = await DisplayContent.findOne({ announcement: old.announcement, screen: old.screen, status: 'active' });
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
  const ended = await DisplayContent.find({ status: 'active', endAt: { $ne: null, $lte: now } }).select('_id screen').lean();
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
```

### `backend/src/services/mediaService.js`

**Purpose:** NEW. Upload validation by file bytes, storage, signed URLs, access rules.

```javascript
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { ALLOWED_MEDIA_MIME } from '../config/constants.js';
import { env } from '../config/env.js';
import { PERMISSIONS as P, hasUserPermission } from '../config/permissions.js';
import { Announcement, Campus, DisplayContent, Media } from '../models/index.js';
import { MAX_IMAGE_BYTES, MAX_VIDEO_BYTES } from '../models/Media.js';
import { ApiError } from '../utils/ApiError.js';
import { canView } from './announcementPolicy.js';
import { recordAudit } from './auditService.js';
import { sniffMediaType } from './displayPolicy.js';

const EXT = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/gif': 'gif', 'image/webp': 'webp', 'video/mp4': 'mp4', 'video/webm': 'webm' };

export const uploadRoot = () => path.resolve(env.uploadDir);

// ------------------------------------------------------------------ signed URLs
/**
 * Browsers load <img>/<video> without an Authorization header, so media is served through
 * short-lived HMAC-signed URLs: /api/media/:id/file?exp=<unix>&sig=<hmac>.
 */
function signature(id, exp) {
  return crypto.createHmac('sha256', `${env.jwtSecret}:media`).update(`${id}.${exp}`).digest('base64url');
}

export function signMediaUrl(id, ttlSeconds = env.mediaUrlTtlSeconds) {
  if (!id) return null;
  const exp = Math.floor(Date.now() / 1000) + Math.max(60, Math.floor(ttlSeconds));
  return `/api/media/${String(id)}/file?exp=${exp}&sig=${signature(String(id), exp)}`;
}

export function verifyMediaSignature(id, exp, sig) {
  const e = Number(exp);
  if (!Number.isInteger(e) || e < Math.floor(Date.now() / 1000) || typeof sig !== 'string') return false;
  const expected = Buffer.from(signature(String(id), e));
  const given = Buffer.from(sig);
  return expected.length === given.length && crypto.timingSafeEqual(expected, given);
}

export function toMediaDTO(m, { ttlSeconds } = {}) {
  return {
    _id: m._id,
    originalName: m.originalName,
    mimeType: m.mimeType,
    kind: m.kind,
    sizeBytes: m.sizeBytes,
    purpose: m.purpose,
    createdAt: m.createdAt,
    url: signMediaUrl(m._id, ttlSeconds),
  };
}

// ------------------------------------------------------------------ upload
/**
 * Store an uploaded file after validating it by its CONTENT (magic bytes), not by the name or
 * the Content-Type the client claims. Only PNG/JPEG/GIF/WebP images and MP4/WebM videos.
 */
export async function storeUpload(user, { buffer, claimedType, originalName, purpose = 'announcement' }, req) {
  if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
    throw new ApiError(400, 'EMPTY_UPLOAD', 'No file received. Send the file as the request body.');
  }
  const mimeType = sniffMediaType(buffer);
  if (!mimeType || !ALLOWED_MEDIA_MIME[mimeType]) {
    await recordAudit(req, { action: 'media.upload', entityType: 'Media', outcome: 'denied', message: `Rejected file "${originalName}" (not an allowed image/video)` });
    throw new ApiError(415, 'UNSUPPORTED_MEDIA', 'Only PNG, JPEG, GIF or WebP images and MP4 or WebM videos are allowed');
  }
  const claimed = String(claimedType || '').split(';')[0].trim().toLowerCase();
  if (claimed && claimed !== 'application/octet-stream' && claimed !== mimeType) {
    throw new ApiError(400, 'MEDIA_TYPE_MISMATCH', `The file content is ${mimeType}, but it was sent as ${claimed}`);
  }
  const kind = ALLOWED_MEDIA_MIME[mimeType];
  const limit = kind === 'video' ? MAX_VIDEO_BYTES : MAX_IMAGE_BYTES;
  if (buffer.length > limit) {
    throw new ApiError(413, 'FILE_TOO_LARGE', `${kind === 'video' ? 'Videos' : 'Images'} can be at most ${Math.round(limit / 1048576)} MB`);
  }
  if (purpose === 'logo' && (kind !== 'image' || !hasUserPermission(user, P.SETTINGS_MANAGE))) {
    throw new ApiError(403, 'FORBIDDEN', 'Only administrators can upload the college logo (images only)');
  }

  const storedName = `${crypto.randomBytes(16).toString('hex')}.${EXT[mimeType]}`;
  const dir = uploadRoot();
  await fs.mkdir(dir, { recursive: true });
  const fullPath = path.join(dir, storedName);
  await fs.writeFile(fullPath, buffer, { flag: 'wx' });

  try {
    const media = await Media.create({
      originalName: String(originalName || `upload.${EXT[mimeType]}`).replace(/[^\w.\- ()]/g, '_').slice(0, 255),
      storedName,
      mimeType,
      kind,
      sizeBytes: buffer.length,
      checksumSha256: crypto.createHash('sha256').update(buffer).digest('hex'),
      storage: { provider: 'local', key: storedName },
      uploadedBy: user.id,
      department: user.department || null,
      purpose,
    });
    await recordAudit(req, { action: 'media.upload', entityType: 'Media', entityId: media._id, message: `Uploaded ${kind} "${media.originalName}" (${Math.round(buffer.length / 1024)} KB)` });
    return toMediaDTO(media);
  } catch (err) {
    await fs.unlink(fullPath).catch(() => {});
    throw err;
  }
}

// ------------------------------------------------------------------ access
/** May this signed-in user use/see this media? (uploader, publishers, admins, or via a visible announcement) */
export async function userCanAccessMedia(user, media) {
  if (!user || !media) return false;
  if (String(media.uploadedBy) === String(user.id)) return true;
  if (media.purpose === 'logo') return true;
  if ([P.ANN_READ_ALL, P.ANN_PUBLISH, P.SETTINGS_MANAGE].some((p) => hasUserPermission(user, p))) return true;
  const anns = await Announcement.find({ 'content.media': media._id }).select('status createdBy').lean();
  return anns.some((a) => canView(user, a));
}

/** Media anyone may load: the college logo, or media on an ACTIVE display. */
export async function isPubliclyDisplayed(mediaId) {
  const [onScreen, logo] = await Promise.all([
    DisplayContent.exists({ 'snapshot.media.id': mediaId, status: 'active' }),
    Campus.exists({ logo: mediaId }),
  ]);
  return Boolean(onScreen || logo);
}

export async function getMediaForUser(user, id) {
  const media = await Media.findById(id);
  if (!media || !(await userCanAccessMedia(user, media))) throw ApiError.notFound('Media not found');
  return toMediaDTO(media);
}

export async function listMyMedia(user, { kind }) {
  const filter = { uploadedBy: user.id, ...(kind ? { kind } : {}) };
  const items = await Media.find(filter).sort({ createdAt: -1 }).limit(50);
  return items.map((m) => toMediaDTO(m));
}

/** Resolve a file for download; throws 404 for anything not allowed (never reveals existence). */
export async function resolveMediaFile(id, { exp, sig }) {
  const media = await Media.findById(id).select('+storage.key');
  if (!media) throw ApiError.notFound('Media not found');
  const allowed = verifyMediaSignature(id, exp, sig) || (await isPubliclyDisplayed(media._id));
  if (!allowed) throw ApiError.notFound('Media not found');
  const file = path.join(uploadRoot(), path.basename(media.storage.key));
  return { media, file };
}

/** Validate that `mediaId` can be attached to an announcement of `contentType` by this user. */
export async function assertAttachableMedia(user, mediaId, contentType) {
  const media = await Media.findById(mediaId).lean();
  if (!media) throw new ApiError(400, 'VALIDATION_ERROR', 'Media not found', [{ field: 'content.media', message: 'Upload the file again' }]);
  if (String(media.uploadedBy) !== String(user.id) && !hasUserPermission(user, P.ANN_READ_ALL)) {
    throw new ApiError(403, 'FORBIDDEN', 'You can only attach media you uploaded', [{ field: 'content.media', message: 'Not your upload' }]);
  }
  const expected = contentType === 'video' ? 'video' : 'image';
  if (media.kind !== expected) {
    throw new ApiError(400, 'VALIDATION_ERROR', `This ${media.kind} cannot be used for ${contentType} content`, [
      { field: 'content.media', message: `Choose a ${expected}` },
    ]);
  }
  return media;
}
```

### `backend/src/services/announcementService.js`

**Purpose:** UPDATED. Image/video content, templates, signed media URLs; target screens include display status.

```javascript
import { ANNOUNCEMENT_STATUS as S, EXPIRABLE_STATUSES } from '../config/constants.js';
import { env } from '../config/env.js';
import { PERMISSIONS as P, hasPermission } from '../config/permissions.js';
import { Announcement, ApprovalLog, AuditLog, Screen } from '../models/index.js';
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

// ------------------------------------------------------------------ CRUD

export async function createAnnouncement(user, body, req) {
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
  await assertNotDuplicate(user, data);

  const ann = await Announcement.create(data);
  await recordAudit(req, {
    action: 'announcement.create',
    entityType: 'Announcement',
    entityId: ann._id,
    message: `Created draft "${ann.title}"`,
    metadata: { category: ann.category, status: ann.status },
  });
  return toDTO(await loadDetailed(ann._id), user);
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

### `backend/src/services/screenStatus.js`

**Purpose:** UPDATED. A disconnect after the last heartbeat means offline.

```javascript
import { env } from '../config/env.js';

/**
 * Derive a screen's connection status from evidence, never from assumptions.
 *  - No heartbeat ever received            -> "unknown"
 *  - Heartbeat within the timeout window   -> "online"  (gateway/receiver reachable)
 *  - Heartbeat older than the timeout      -> "offline"
 * "online" describes connectivity only; it is NOT proof that content is visible on the LED.
 */
export function effectiveConnectionStatus(screen, now = new Date(), timeoutSeconds = env.screenHeartbeatTimeoutSeconds) {
  if (!screen?.lastHeartbeatAt) return 'unknown';
  // Phase 5: a receiver/gateway that disconnected after its last heartbeat is offline immediately.
  if (screen.lastDisconnectAt && new Date(screen.lastDisconnectAt) >= new Date(screen.lastHeartbeatAt)) return 'offline';
  const ageMs = now.getTime() - new Date(screen.lastHeartbeatAt).getTime();
  return ageMs <= timeoutSeconds * 1000 ? 'online' : 'offline';
}

export function statusNote(screen) {
  if (screen.isDemo) {
    return 'Demo record. Content is rendered only in the browser LED simulator — no physical screen is connected.';
  }
  if (screen.integrationMode === 'simulated') {
    return 'Simulated screen. Content is rendered only in the browser LED simulator.';
  }
  if (!screen.gateway) {
    return 'Hardware screen without a gateway — cannot be reached.';
  }
  if (screen.controller?.protocol === 'usb_file') {
    return 'Controller supports USB file upload only. Publishing requires a technician-assisted workflow.';
  }
  if (screen.controller?.brand === 'unknown' || screen.controller?.protocol === 'unknown') {
    return 'Controller model/protocol not yet identified. No adapter is available until documented specs are obtained.';
  }
  return 'Hardware screen. Status reflects gateway heartbeat, not confirmed display output.';
}

export function toScreenDTO(screen, now = new Date()) {
  const obj = typeof screen.toObject === 'function' ? screen.toObject() : { ...screen };
  return {
    ...obj,
    connectionStatus: effectiveConnectionStatus(obj, now),
    statusNote: statusNote(obj),
  };
}
```

### `backend/src/services/expiryJob.js`

**Purpose:** UPDATED. Also activates scheduled content and expires ended display content.

```javascript
import { isDbConnected } from '../config/db.js';
import { expireDueAnnouncements } from './announcementService.js';
import { runDisplaySchedule } from './ledService.js';

let timer = null;

/**
 * Every minute, mark announcements whose end time has passed as EXPIRED, and (Phase 5)
 * activate scheduled display content / expire ended display content.
 * (Reads also expire due items on demand, so the UI is current even between runs.)
 */
export function startAnnouncementExpiryJob(intervalMs = 30_000) {
  if (timer) return timer;
  const tick = async () => {
    if (!isDbConnected()) return;
    try {
      const n = await expireDueAnnouncements();
      if (n) console.log(`[expiry] ${n} announcement(s) marked expired`);
      // Phase 5: start scheduled content, expire ended content, re-sync open display pages.
      const r = await runDisplaySchedule();
      if (r.activated || r.expiredContent) console.log(`[schedule] activated ${r.activated}, expired ${r.expiredContent} display item(s)`);
    } catch (err) {
      console.error('[expiry] Failed:', err.message);
    }
  };
  timer = setInterval(tick, intervalMs);
  timer.unref();
  return timer;
}

export function stopAnnouncementExpiryJob() {
  if (timer) clearInterval(timer);
  timer = null;
}
```

### `backend/src/validation/screenSchemas.js`

**Purpose:** NEW. Screen, publish, deliveries, branding, gateway and heartbeat schemas.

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

export const heartbeatSchema = z
  .object({
    softwareVersion: z.string().max(40).optional(),
    screens: z.array(z.object({ screenId: objectId, reachable: z.boolean() }).strict()).max(200).optional(),
  })
  .strict();
```

### `backend/src/validation/announcementSchemas.js`

**Purpose:** UPDATED. All content types, media, template and new display settings.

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

### `backend/src/controllers/screenController.js`

**Purpose:** NEW (replaces screens.controller.js, now deleted). Screen list/details/status, registration, edit, display keys, history, monitoring summary.

```javascript
import { env } from '../config/env.js';
import { PERMISSIONS, hasPermission } from '../config/permissions.js';
import { Campus, Department, DisplayContent, Gateway, PublishingLog, Screen } from '../models/index.js';
import { recordAudit } from '../services/auditService.js';
import { buildPlaylist } from '../services/displayPolicy.js';
import { clearDisplayKey, issueDisplayKey, receiverCount, refreshScreens, toDisplayItem } from '../services/displayService.js';
import { gatewayStatus, listGateways, toGatewayDTO } from '../services/gatewayService.js';
import { deliveryDTO, listDeliveries } from '../services/ledService.js';
import { effectiveConnectionStatus, statusNote, toScreenDTO } from '../services/screenStatus.js';
import { ApiError } from '../utils/ApiError.js';
import { created, ok, paginationMeta, parsePagination } from '../utils/apiResponse.js';
import { escapeRegex } from '../utils/sanitize.js';
import { assertObjectId } from '../utils/validators.js';

const POPULATE = [
  { path: 'campus', select: 'name code timezone' },
  { path: 'departments', select: 'name code' },
  { path: 'gateway', select: 'name status lastHeartbeatAt lastDisconnectAt connectedAt isSimulated isActive type apiKeyPrefix softwareVersion supportedAdapters location' },
];

/** Screen + live information (status, current content, receivers, gateway). */
function enrich(screen, contentsByScreen, now) {
  const dto = toScreenDTO(screen, now);
  const items = contentsByScreen.get(String(screen._id)) || [];
  const { nowPlaying, upcoming, emergencyOverride } = buildPlaylist(items, now);
  return {
    ...dto,
    displayUrl: `/display/${screen.slug}`,
    hasDisplayKey: Boolean(screen.displayKeyPrefix),
    liveReceivers: screen.integrationMode === 'simulated' ? receiverCount(screen._id) : null,
    gateway: screen.gateway ? toGatewayDTO(screen.gateway) : null,
    gatewayStatus: screen.gateway ? gatewayStatus(screen.gateway) : 'none',
    currentContent: nowPlaying[0] ? { id: String(nowPlaying[0]._id), title: nowPlaying[0].snapshot.title, contentType: nowPlaying[0].snapshot.contentType, isEmergency: nowPlaying[0].snapshot.isEmergency } : null,
    nowPlayingCount: nowPlaying.length,
    upcomingCount: upcoming.length,
    emergencyOverride,
  };
}

async function activeContentMap(screenIds) {
  const items = await DisplayContent.find({ screen: { $in: screenIds }, status: 'active' }).lean();
  const map = new Map();
  for (const c of items) {
    const k = String(c.screen);
    if (!map.has(k)) map.set(k, []);
    map.get(k).push(c);
  }
  return map;
}

// GET /api/screens
export async function listScreens(req, res) {
  const q = req.validatedQuery;
  const pg = parsePagination(q);
  const filter = { isActive: true };
  if (q.campus) filter.campus = q.campus;
  if (q.department) filter.departments = q.department;
  if (q.assignable === 'true' && !hasPermission(req.user.role, PERMISSIONS.SCREENS_TARGET_ANY)) {
    filter.departments = req.user.department ? req.user.department : { $in: [] };
  }
  if (q.integrationMode) filter.integrationMode = q.integrationMode;
  if (q.screenType) filter.screenType = q.screenType;
  if (q.displayStatus) filter.displayStatus = q.displayStatus;
  if (q.search) {
    const rx = new RegExp(escapeRegex(q.search), 'i');
    filter.$or = [{ name: rx }, { building: rx }, { code: rx }, { location: rx }, { slug: rx }];
  }

  const now = new Date();
  if (q.status) {
    // Same rules as screenStatus.effectiveConnectionStatus, expressed as a query.
    const cutoff = new Date(now.getTime() - env.screenHeartbeatTimeoutSeconds * 1000);
    const disconnectedAfterHeartbeat = { $gte: [{ $ifNull: ['$lastDisconnectAt', new Date(0)] }, '$lastHeartbeatAt'] };
    if (q.status === 'unknown') filter.lastHeartbeatAt = null;
    if (q.status === 'online') {
      filter.lastHeartbeatAt = { $gte: cutoff };
      filter.$expr = { $not: [disconnectedAfterHeartbeat] };
    }
    if (q.status === 'offline') {
      filter.lastHeartbeatAt = { $ne: null };
      filter.$expr = { $or: [{ $lt: ['$lastHeartbeatAt', cutoff] }, disconnectedAfterHeartbeat] };
    }
  }

  const [items, total] = await Promise.all([
    Screen.find(filter).populate(POPULATE).sort({ name: 1 }).skip(pg.skip).limit(pg.limit),
    Screen.countDocuments(filter),
  ]);
  const contents = await activeContentMap(items.map((s) => s._id));
  return ok(res, items.map((s) => enrich(s, contents, now)), paginationMeta(pg, total));
}

// GET /api/screens/:id
export async function getScreen(req, res) {
  assertObjectId(req.params.id);
  const screen = await Screen.findById(req.params.id).populate(POPULATE);
  if (!screen) throw ApiError.notFound('Screen not found');
  const now = new Date();
  const contents = await activeContentMap([screen._id]);
  const items = contents.get(String(screen._id)) || [];
  const { nowPlaying, upcoming } = buildPlaylist(items, now);
  const recent = await PublishingLog.find({ screen: screen._id })
    .sort({ createdAt: -1 })
    .limit(5)
    .populate([{ path: 'announcement', select: 'title' }, { path: 'screen', select: 'name code slug' }, { path: 'initiatedBy', select: 'name role' }]);
  return ok(res, {
    ...enrich(screen, contents, now),
    activeContent: [...nowPlaying, ...upcoming].map((c) => ({ ...toDisplayItem(c), playingNow: nowPlaying.includes(c) })),
    recentDeliveries: recent.map(deliveryDTO),
  });
}

// GET /api/screens/:id/status
export async function getScreenStatus(req, res) {
  assertObjectId(req.params.id);
  const screen = await Screen.findById(req.params.id)
    .select('name code slug integrationMode isDemo displayStatus lastHeartbeatAt lastDisconnectAt lastStatusChangeAt lastSuccessfulDeliveryAt lastContentUpdateAt gateway controller capabilities')
    .populate({ path: 'gateway', select: 'name status lastHeartbeatAt lastDisconnectAt isSimulated isActive' })
    .lean();
  if (!screen) throw ApiError.notFound('Screen not found');

  return ok(res, {
    screenId: screen._id,
    name: screen.name,
    code: screen.code,
    integrationMode: screen.integrationMode,
    isDemo: screen.isDemo,
    displayStatus: screen.displayStatus,
    connectionStatus: effectiveConnectionStatus(screen),
    liveReceivers: screen.integrationMode === 'simulated' ? receiverCount(screen._id) : null,
    lastHeartbeatAt: screen.lastHeartbeatAt,
    lastDisconnectAt: screen.lastDisconnectAt,
    lastStatusChangeAt: screen.lastStatusChangeAt,
    lastSuccessfulDeliveryAt: screen.lastSuccessfulDeliveryAt,
    lastContentUpdateAt: screen.lastContentUpdateAt,
    gateway: screen.gateway
      ? { id: screen.gateway._id, name: screen.gateway.name, status: gatewayStatus(screen.gateway), isSimulated: screen.gateway.isSimulated }
      : null,
    displayConfirmationSupported: Boolean(screen.capabilities?.displayConfirmation),
    note: statusNote(screen),
    checkedAt: new Date().toISOString(),
  });
}

// ------------------------------------------------------------------ registration (Super Admin)

async function assertRefs(body) {
  if (body.campus && !(await Campus.exists({ _id: body.campus }))) throw ApiError.badRequest('Campus not found', [{ field: 'campus', message: 'Campus not found' }]);
  if (body.departments?.length) {
    const n = await Department.countDocuments({ _id: { $in: body.departments } });
    if (n !== new Set(body.departments).size) throw ApiError.badRequest('Department not found', [{ field: 'departments', message: 'Unknown department' }]);
  }
  if (body.gateway) {
    const gw = await Gateway.findById(body.gateway).lean();
    if (!gw) throw ApiError.badRequest('Gateway not found', [{ field: 'gateway', message: 'Unknown gateway' }]);
    if (body.integrationMode === 'hardware' && gw.isSimulated) {
      throw ApiError.badRequest('A hardware screen needs a physical gateway', [{ field: 'gateway', message: 'Choose a physical gateway' }]);
    }
  }
}

// POST /api/screens
export async function createScreen(req, res) {
  const body = req.body;
  if (!body.campus) body.campus = (await Campus.findOne({ isActive: true }).sort({ createdAt: 1 }).select('_id').lean())?._id;
  if (!body.campus) throw ApiError.badRequest('Create a campus first');
  if (!body.gateway && (body.integrationMode || 'simulated') === 'simulated') {
    body.gateway = (await Gateway.findOne({ isSimulated: true }).select('_id').lean())?._id || null;
  }
  await assertRefs(body);
  const screen = new Screen({ ...body, isDemo: false, createdBy: req.user.id });
  await screen.save();
  await recordAudit(req, { action: 'screen.register', entityType: 'Screen', entityId: screen._id, message: `Registered screen "${screen.name}" (${screen.code})`, metadata: { integrationMode: screen.integrationMode } });
  await screen.populate(POPULATE);
  return created(res, enrich(screen, new Map(), new Date()));
}

// PUT /api/screens/:id
export async function updateScreen(req, res) {
  assertObjectId(req.params.id);
  const screen = await Screen.findById(req.params.id);
  if (!screen) throw ApiError.notFound('Screen not found');
  const body = req.body;
  await assertRefs({ ...body, integrationMode: body.integrationMode ?? screen.integrationMode });

  const before = { displayStatus: screen.displayStatus, integrationMode: screen.integrationMode, gateway: String(screen.gateway || '') };
  const plain = screen.toObject();
  for (const [k, v] of Object.entries(body)) {
    if (k === 'dimensions' || k === 'controller' || k === 'capabilities') {
      screen.set(k, { ...(plain[k] || {}), ...v }); // merge nested settings, keep unspecified ones
    } else {
      screen.set(k, v);
    }
  }
  await screen.save();
  await recordAudit(req, {
    action: 'screen.update',
    entityType: 'Screen',
    entityId: screen._id,
    message: `Updated screen "${screen.name}"`,
    metadata: { fields: Object.keys(body), before, after: { displayStatus: screen.displayStatus, integrationMode: screen.integrationMode } },
  });
  await refreshScreens([screen._id]); // e.g. maintenance banner / new dimensions on open display pages
  await screen.populate(POPULATE);
  const contents = await activeContentMap([screen._id]);
  return ok(res, enrich(screen, contents, new Date()));
}

// POST /api/screens/:id/display-key  (returns the key ONCE)
export async function createDisplayKey(req, res) {
  assertObjectId(req.params.id);
  const key = await issueDisplayKey(req.params.id);
  await recordAudit(req, { action: 'screen.display_key', entityType: 'Screen', entityId: req.params.id, message: 'Issued a new display key' });
  return ok(res, { key, note: 'Copy it now — it is not shown again. Open the display page as /display/<slug>?key=<key>.' });
}

// DELETE /api/screens/:id/display-key
export async function deleteDisplayKey(req, res) {
  assertObjectId(req.params.id);
  await clearDisplayKey(req.params.id);
  await recordAudit(req, { action: 'screen.display_key_removed', entityType: 'Screen', entityId: req.params.id, message: 'Removed display key (page is open to anyone with the link)' });
  return ok(res, { removed: true });
}

// GET /api/screens/:id/history
export async function getScreenHistory(req, res) {
  assertObjectId(req.params.id);
  const q = req.validatedQuery;
  const { items, meta } = await listDeliveries({ ...q, screen: req.params.id });
  return ok(res, items, meta);
}

// GET /api/screens/monitoring/summary
export async function getMonitoringSummary(_req, res) {
  const now = new Date();
  const screens = await Screen.find({ isActive: true }).populate(POPULATE).sort({ name: 1 });
  const contents = await activeContentMap(screens.map((s) => s._id));
  const list = screens.map((s) => enrich(s, contents, now));
  const counts = { total: list.length, online: 0, offline: 0, unknown: 0, maintenance: 0, disabled: 0, simulated: 0, hardware: 0 };
  for (const s of list) {
    counts[s.connectionStatus] += 1;
    if (s.displayStatus !== 'active') counts[s.displayStatus] += 1;
    counts[s.integrationMode] += 1;
  }
  const since = new Date(now.getTime() - 24 * 3600e3);
  const [failures, byState] = await Promise.all([
    PublishingLog.find({ state: { $in: ['failed', 'unknown'] }, createdAt: { $gte: since } })
      .sort({ createdAt: -1 })
      .limit(10)
      .populate([{ path: 'announcement', select: 'title' }, { path: 'screen', select: 'name code slug' }, { path: 'initiatedBy', select: 'name role' }]),
    PublishingLog.aggregate([{ $match: { createdAt: { $gte: since } } }, { $group: { _id: '$state', n: { $sum: 1 } } }]),
  ]);
  return ok(res, {
    counts,
    screens: list,
    gateways: await listGateways(),
    last24h: Object.fromEntries(byState.map((r) => [r._id, r.n])),
    recentProblems: failures.map(deliveryDTO),
    generatedAt: now.toISOString(),
  });
}
```

### `backend/src/controllers/displayController.js`

**Purpose:** NEW. Feed, publish, deliveries, retry, removal, branding.

```javascript
import { getBranding, getPublicFeed, updateBranding } from '../services/displayService.js';
import { listDeliveries, publishAnnouncement, removeDisplayContent, retryDelivery } from '../services/ledService.js';
import { ok } from '../utils/apiResponse.js';
import { assertObjectId } from '../utils/validators.js';

// GET /api/display/screens/:ident   (public — what a live display page shows; ?key= if the screen has one)
export async function getDisplayFeed(req, res) {
  const key = typeof req.query.key === 'string' ? req.query.key : undefined;
  res.set('Cache-Control', 'no-store');
  return ok(res, await getPublicFeed(req.params.ident, key));
}

// POST /api/display/publish   { announcementId, screenIds[] }
export async function publish(req, res) {
  return ok(res, await publishAnnouncement(req.user, req.body, req));
}

// GET /api/display/deliveries
export async function getDeliveries(req, res) {
  const { items, meta } = await listDeliveries(req.validatedQuery);
  return ok(res, items, meta);
}

// POST /api/display/deliveries/:id/retry
export async function retry(req, res) {
  assertObjectId(req.params.id);
  return ok(res, await retryDelivery(req.user, req.params.id, req));
}

// DELETE /api/display/content/:id   (stop showing an item on a screen)
export async function removeContent(req, res) {
  assertObjectId(req.params.id);
  return ok(res, await removeDisplayContent(req.user, req.params.id, req));
}

// GET /api/display/branding
export async function getBrandingHandler(_req, res) {
  return ok(res, await getBranding());
}

// PUT /api/display/branding
export async function putBranding(req, res) {
  return ok(res, await updateBranding(req.user, req.body, req));
}
```

### `backend/src/routes/screenRoutes.js`

**Purpose:** NEW. /api/screens.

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
import { createScreenSchema, deliveriesQuery, listScreensQuery, updateScreenSchema } from '../validation/screenSchemas.js';

/**
 * LED screen management.
 *   read     screens:read     (Super Admin, Principal, Staff, LED Operator)
 *   monitor  screens:monitor  (Super Admin, Principal, LED Operator) or announcements:publish
 *   manage   screens:manage   (Super Admin only) — register/edit screens, display keys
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

export default router;
```

### `backend/src/routes/displayRoutes.js`

**Purpose:** NEW. /api/display.

```javascript
import { Router } from 'express';
import { PERMISSIONS as P } from '../config/permissions.js';
import {
  getBrandingHandler,
  getDeliveries,
  getDisplayFeed,
  publish,
  putBranding,
  removeContent,
  retry,
} from '../controllers/displayController.js';
import { authenticate } from '../middleware/authMiddleware.js';
import { requireDb } from '../middleware/requireDb.js';
import { requireAnyPermission, requirePermission } from '../middleware/roleMiddleware.js';
import { validateBody, validateQuery } from '../middleware/validationMiddleware.js';
import { brandingSchema, deliveriesQuery, publishSchema } from '../validation/screenSchemas.js';

/**
 * Display engine routes.
 *   public  GET  /display/screens/:ident        live display page feed (approved, published content only)
 *   public  GET  /display/branding              college name + logo for display pages
 *   operator POST /display/publish              announcements:publish (LED Operator, Super Admin)
 *   operator POST /display/deliveries/:id/retry announcements:publish
 *   operator DELETE /display/content/:id        announcements:publish
 *   monitor GET  /display/deliveries            screens:monitor or announcements:publish
 *   admin   PUT  /display/branding              settings:manage
 */
const router = Router();
router.use(requireDb);

router.get('/screens/:ident', getDisplayFeed);
router.get('/branding', getBrandingHandler);

const canPublish = [authenticate, requirePermission(P.ANN_PUBLISH)];
router.post('/publish', ...canPublish, validateBody(publishSchema), publish);
router.post('/deliveries/:id/retry', ...canPublish, retry);
router.delete('/content/:id', ...canPublish, removeContent);

router.get('/deliveries', authenticate, requireAnyPermission(P.SCREENS_MONITOR, P.ANN_PUBLISH), validateQuery(deliveriesQuery), getDeliveries);

router.put('/branding', authenticate, requirePermission(P.SETTINGS_MANAGE), validateBody(brandingSchema), putBranding);

export default router;
```

### `backend/src/routes/gatewayRoutes.js`

**Purpose:** NEW. /api/gateways (+ key-authenticated heartbeat).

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
import { gatewayCreateSchema, gatewayUpdateSchema, heartbeatSchema } from '../validation/screenSchemas.js';

/**
 * Gateways.
 *   GET  /gateways                       screens:monitor or announcements:publish
 *   POST /gateways                       screens:manage   → { gateway, apiKey }  (key shown ONCE)
 *   POST /gateways/register              alias of POST /gateways (Phase 1 API plan)
 *   PUT  /gateways/:id                   screens:manage
 *   POST /gateways/:id/rotate-key        screens:manage   → { gateway, apiKey }
 *   POST /gateways/:id/heartbeat         GATEWAY auth: header "X-Gateway-Key" (no user session)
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
router.post('/:id/rotate-key', ...manage, async (req, res) => {
  assertObjectId(req.params.id);
  return ok(res, await rotateGatewayKey(req.user, req.params.id, req));
});

export default router;
```

### `backend/src/routes/mediaRoutes.js`

**Purpose:** NEW. /api/media (raw-body upload, signed file access).

```javascript
import express, { Router } from 'express';
import { PERMISSIONS as P } from '../config/permissions.js';
import { authenticate } from '../middleware/authMiddleware.js';
import { requireDb } from '../middleware/requireDb.js';
import { requireAnyPermission } from '../middleware/roleMiddleware.js';
import { MAX_VIDEO_BYTES } from '../models/Media.js';
import { getMediaForUser, listMyMedia, resolveMediaFile, storeUpload } from '../services/mediaService.js';
import { ApiError } from '../utils/ApiError.js';
import { created, ok } from '../utils/apiResponse.js';
import { assertObjectId } from '../utils/validators.js';

/**
 * Media library.
 *   POST /api/media?purpose=announcement|logo   body = the raw file (Content-Type: image/png …)
 *                                               header X-File-Name: <url-encoded original name>
 *   GET  /api/media                             your uploads (signed URLs)
 *   GET  /api/media/:id                         metadata + signed URL (if you may see it)
 *   GET  /api/media/:id/file?exp=&sig=          the file (signed URL, or media on an active display)
 */
const router = Router();

// Accept any content type here; the service validates by magic bytes, not by this header.
const rawBody = express.raw({ type: () => true, limit: MAX_VIDEO_BYTES + 1024 });

router.post(
  '/',
  requireDb,
  authenticate,
  requireAnyPermission(P.ANN_CREATE, P.EMERGENCY_CREATE, P.SETTINGS_MANAGE),
  rawBody,
  async (req, res) => {
    let name = 'upload';
    try {
      name = decodeURIComponent(req.get('x-file-name') || 'upload');
    } catch {
      // keep default
    }
    const purpose = req.query.purpose === 'logo' ? 'logo' : 'announcement';
    const media = await storeUpload(req.user, { buffer: req.body, claimedType: req.get('content-type'), originalName: name, purpose }, req);
    return created(res, media);
  },
);

router.get('/', requireDb, authenticate, async (req, res) => {
  const kind = ['image', 'video'].includes(req.query.kind) ? req.query.kind : undefined;
  return ok(res, await listMyMedia(req.user, { kind }));
});

router.get('/:id', requireDb, authenticate, async (req, res) => {
  assertObjectId(req.params.id);
  return ok(res, await getMediaForUser(req.user, req.params.id));
});

router.get('/:id/file', requireDb, async (req, res, next) => {
  assertObjectId(req.params.id);
  const { media, file } = await resolveMediaFile(req.params.id, { exp: req.query.exp, sig: req.query.sig });
  res.set({
    'Content-Type': media.mimeType,
    'X-Content-Type-Options': 'nosniff',
    'Content-Security-Policy': "default-src 'none'; sandbox",
    'Cross-Origin-Resource-Policy': 'cross-origin', // display pages may run on another origin
    'Cache-Control': 'private, max-age=300',
  });
  return res.sendFile(file, { headers: { 'Content-Disposition': 'inline' } }, (err) => {
    if (err && !res.headersSent) next(ApiError.notFound('Media file is missing'));
  });
});

export default router;
```

### `backend/src/routes/referenceRoutes.js`

**Purpose:** NEW. /api/campuses, /api/departments.

```javascript
import { Router } from 'express';
import { authenticate } from '../middleware/authMiddleware.js';
import { requireDb } from '../middleware/requireDb.js';
import { Campus, Department } from '../models/index.js';
import { ok } from '../utils/apiResponse.js';

/**
 * Read-only reference data for forms (any signed-in user).
 * Middleware is applied PER ROUTE: this router is mounted at "/", so a router-wide
 * authenticate would turn every unknown URL into 401 instead of 404.
 */
const router = Router();
const signedIn = [requireDb, authenticate];

router.get('/campuses', ...signedIn, async (_req, res) => {
  const items = await Campus.find({ isActive: true }).select('name code timezone displayName').sort({ name: 1 }).lean();
  return ok(res, items);
});

router.get('/departments', ...signedIn, async (_req, res) => {
  const items = await Department.find({ isActive: true }).select('name code campus').sort({ code: 1 }).lean();
  return ok(res, items);
});

export default router;
```

### `backend/src/routes/index.js`

**Purpose:** UPDATED. Mounts the Phase 5 routers; legacy simulator endpoint kept.

```javascript
import { Router } from 'express';
import { PERMISSIONS } from '../config/permissions.js';
import { getDashboardSummary } from '../controllers/dashboard.controller.js';
import { getHealth } from '../controllers/health.controller.js';
import { getSimulatorContent } from '../controllers/simulator.controller.js';
import { authenticate } from '../middleware/authMiddleware.js';
import { requireDb } from '../middleware/requireDb.js';
import { requirePermission } from '../middleware/roleMiddleware.js';
import announcementRoutes from './announcementRoutes.js';
import approvalRoutes from './approvalRoutes.js';
import authRoutes from './authRoutes.js';
import displayRoutes from './displayRoutes.js';
import gatewayRoutes from './gatewayRoutes.js';
import mediaRoutes from './mediaRoutes.js';
import notificationRoutes from './notificationRoutes.js';
import referenceRoutes from './referenceRoutes.js';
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
router.use('/', referenceRoutes); // GET /campuses, GET /departments

router.get('/dashboard/summary', requireDb, authenticate, requirePermission(PERMISSIONS.DASHBOARD_READ), getDashboardSummary);

router.get('/simulator/screens/:id/content', requireDb, getSimulatorContent);

export default router;
```

### `backend/src/socket/index.js`

**Purpose:** UPDATED. Monitor and all-user emit helpers.

```javascript
import { Server } from 'socket.io';
import { env } from '../config/env.js';
import { User } from '../models/User.js';
import { verifyAccessToken } from '../services/tokenService.js';

/**
 * Authenticated Socket.IO server.
 *  - Clients connect with   io(url, { auth: { token: <access token> } })
 *  - The token is verified exactly like the REST API (signature, issuer, audience, expiry,
 *    active account, token version). Unauthenticated sockets are refused.
 *  - Each socket joins   user:<id>   and   role:<role>   rooms; the server only ever emits to
 *    those rooms, so a client cannot subscribe to someone else's events.
 *
 * Events emitted (Phase 4):
 *   notification:new        → recipient        { _id, type, title, message, link, createdAt, isRead }
 *   announcement:submitted  → approvers        { id, title, status, isEmergency }
 *   announcement:approved   → author, operators, approvers  { id, title, status }
 *   announcement:rejected   → author, approvers { id, title, status, reason }
 */
let io = null;

function authError(code, message) {
  const err = new Error(message || code);
  err.data = { code };
  return err;
}

export function initSocket(httpServer) {
  io = new Server(httpServer, {
    path: '/socket.io',
    cors: { origin: env.corsOrigins, credentials: true },
    serveClient: false,
  });

  io.use(async (socket, next) => {
    const token = socket.handshake.auth?.token;
    if (!token || typeof token !== 'string') return next(authError('UNAUTHORIZED', 'Authentication required'));
    let payload;
    try {
      payload = verifyAccessToken(token);
    } catch (err) {
      return next(authError(err?.name === 'TokenExpiredError' ? 'TOKEN_EXPIRED' : 'INVALID_TOKEN'));
    }
    try {
      const user = await User.findById(payload.sub).select('name role isActive tokenVersion').lean();
      if (!user) return next(authError('INVALID_TOKEN'));
      if (!user.isActive) return next(authError('ACCOUNT_DISABLED'));
      if ((user.tokenVersion ?? 0) !== payload.tv) return next(authError('SESSION_REVOKED'));
      socket.data.user = { id: String(user._id), role: user.role, name: user.name };
      return next();
    } catch {
      return next(authError('AUTH_FAILED'));
    }
  });

  io.on('connection', (socket) => {
    const { id, role } = socket.data.user;
    socket.join(`user:${id}`);
    socket.join(`role:${role}`);
    socket.emit('session:ready', { userId: id, role });
  });

  return io;
}

export function getIO() {
  return io;
}

/** No-ops when Socket.IO is not running (e.g. in REST-only tests). */
export function emitToUser(userId, event, payload) {
  if (io && userId) io.to(`user:${String(userId)}`).emit(event, payload);
}

export function emitToUsers(userIds, event, payload) {
  if (!io) return;
  const rooms = [...new Set(userIds.filter(Boolean).map((id) => `user:${String(id)}`))];
  if (rooms.length) io.to(rooms).emit(event, payload);
}

export function emitToRole(role, event, payload) {
  if (io) io.to(`role:${role}`).emit(event, payload);
}

/** Phase 5: screen/gateway status and delivery events go to everyone who monitors screens. */
export const MONITOR_ROLES = ['super_admin', 'principal', 'led_operator'];
export function emitToMonitors(event, payload) {
  if (io) io.to(MONITOR_ROLES.map((r) => `role:${r}`)).emit(event, payload);
}

/** Every signed-in user (used for emergency alerts). */
export function emitToAllUsers(event, payload) {
  if (io) io.of('/').emit(event, payload);
}

export async function closeSocket() {
  if (io) {
    await new Promise((resolve) => io.close(() => resolve()));
    io = null;
  }
}
```

### `backend/src/socket/realtime.js`

**Purpose:** NEW. Starts the /, /display and /gateway namespaces.

```javascript
import { registerDisplayNamespace } from '../services/displayService.js';
import { registerGatewayNamespace } from '../services/gatewayService.js';
import { initSocket } from './index.js';

/**
 * Start all Socket.IO channels on the HTTP server:
 *   "/"         signed-in users (JWT)            notifications, workflow, screen/delivery status
 *   "/display"  live display pages (screen slug + optional display key)   content push
 *   "/gateway"  gateway agents (gateway id + API key)                     delivery + heartbeats
 */
export function initRealtime(httpServer) {
  const io = initSocket(httpServer);
  registerDisplayNamespace(io);
  registerGatewayNamespace(io);
  return io;
}
```

### `backend/src/server.js`

**Purpose:** UPDATED. Uses initRealtime.

```javascript
import http from 'node:http';
import { createApp } from './app.js';
import { connectWithRetry, disconnectDb } from './config/db.js';
import { assertValidEnv, env } from './config/env.js';
import { startAnnouncementExpiryJob, stopAnnouncementExpiryJob } from './services/expiryJob.js';
import { closeSocket } from './socket/index.js';
import { initRealtime } from './socket/realtime.js';

assertValidEnv();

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

let shuttingDown = false;
async function shutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`[api] ${signal} received, shutting down gracefully...`);
  stopAnnouncementExpiryJob();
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
```

---

## Backend — scripts

### `backend/scripts/migrate-phase5.js`

**Purpose:** NEW. Idempotent migration (slugs, new fields, state rename, indexes).

```javascript
/**
 * Phase 5 database migration (idempotent — safe to run more than once).
 *   1. screens: slug (from code; demo screens → main-gate / cse / auditorium), screenType,
 *      orientation, displayStatus, controller.connectionType, dimensions.pixelPitchMm.
 *   2. publishinglogs: delivery state "sent_to_gateway" → "gateway_received".
 *   3. announcements: template + new display settings defaults.
 *   4. media: purpose default.
 *   5. Builds indexes (screens.slug unique, displaycontents, publishinglogs).
 * Usage:  npm run migrate:phase5
 */
import mongoose from 'mongoose';
import { env } from '../src/config/env.js';
import { DisplayContent, Gateway, Media, PublishingLog, Screen } from '../src/models/index.js';
import { slugify } from '../src/services/displayPolicy.js';

const KNOWN = {
  'MAIN-GATE': { slug: 'main-gate', screenType: 'outdoor_led', pixelPitchMm: 10 },
  'CSE-DEPT': { slug: 'cse', screenType: 'scrolling_board', pixelPitchMm: 5 },
  AUDITORIUM: { slug: 'auditorium', screenType: 'digital_notice', pixelPitchMm: 2.5 },
};

async function main() {
  console.log(`[migrate] Connecting to ${env.mongodbUri.replace(/\/\/[^@]*@/, '//***@')}`);
  await mongoose.connect(env.mongodbUri, { serverSelectionTimeoutMS: 8000 });
  const db = mongoose.connection;
  const screens = db.collection('screens');

  const used = new Set((await screens.find({ slug: { $exists: true, $ne: null } }).project({ slug: 1 }).toArray()).map((s) => s.slug));
  const missing = await screens.find({ $or: [{ slug: { $exists: false } }, { slug: null }] }).toArray();
  for (const s of missing) {
    const known = KNOWN[s.code] || {};
    let slug = known.slug || slugify(s.code) || `screen-${String(s._id).slice(-6)}`;
    let i = 2;
    while (used.has(slug)) slug = `${known.slug || slugify(s.code)}-${i++}`;
    used.add(slug);
    await screens.updateOne(
      { _id: s._id },
      {
        $set: {
          slug,
          screenType: s.screenType || known.screenType || 'indoor_led',
          orientation: s.orientation || ((s.dimensions?.heightPx || 0) > (s.dimensions?.widthPx || 0) ? 'portrait' : 'landscape'),
          displayStatus: s.displayStatus || 'active',
          'controller.connectionType': s.controller?.connectionType || (s.integrationMode === 'hardware' ? 'other' : 'simulated'),
          'dimensions.pixelPitchMm': s.dimensions?.pixelPitchMm ?? known.pixelPitchMm ?? null,
          lastDisconnectAt: s.lastDisconnectAt ?? null,
          lastContentUpdateAt: s.lastContentUpdateAt ?? null,
          notes: s.notes ?? '',
        },
      },
    );
    console.log(`[migrate] screen ${s.code} → /display/${slug}`);
  }

  const r1 = await db.collection('publishinglogs').updateMany({ state: 'sent_to_gateway' }, { $set: { state: 'gateway_received' } });
  const r2 = await db.collection('publishinglogs').updateMany(
    { 'stateHistory.state': 'sent_to_gateway' },
    { $set: { 'stateHistory.$[e].state': 'gateway_received' } },
    { arrayFilters: [{ 'e.state': 'sent_to_gateway' }] },
  );
  console.log(`[migrate] delivery state sent_to_gateway → gateway_received: ${r1.modifiedCount} (+${r2.modifiedCount} histories)`);

  const anns = db.collection('announcements');
  const r3 = await anns.updateMany({ template: { $exists: false } }, { $set: { template: 'none' } });
  for (const [field, value] of [['fontFamily', 'led_mono'], ['transition', 'fade'], ['showLogo', false], ['logoPosition', 'left'], ['mediaFit', 'contain']]) {
    await anns.updateMany({ [`displaySettings.${field}`]: { $exists: false } }, { $set: { [`displaySettings.${field}`]: value } });
  }
  console.log(`[migrate] announcements template default: ${r3.modifiedCount}`);

  const r4 = await db.collection('media').updateMany({ purpose: { $exists: false } }, { $set: { purpose: 'announcement' } });
  console.log(`[migrate] media purpose default: ${r4.modifiedCount}`);

  for (const m of [Screen, DisplayContent, PublishingLog, Gateway, Media]) await m.syncIndexes();
  console.log('[migrate] Indexes synced (screens, displaycontents, publishinglogs, gateways, media)');
  console.log('[migrate] Done.');
}

main()
  .catch((err) => {
    console.error('[migrate] Failed:', err.message);
    process.exitCode = 1;
  })
  .finally(() => mongoose.disconnect());
```

### `backend/scripts/seed.js`

**Purpose:** UPDATED. Demo screens main-gate / cse / auditorium with types, pixel pitch and connection types; campus display name.

```javascript
/**
 * Seeds DEMO data for local development:
 *   - 1 campus, 3 departments
 *   - 1 SIMULATED gateway
 *   - 3 DEMO screens (Main Gate, CSE Department, Auditorium) — simulator only, NOT real hardware
 *   - 1 Super Admin account from SEED_SUPERADMIN_* environment variables (no hardcoded password)
 *
 * Safe to run repeatedly (upserts by code/email).
 * Usage:  npm run seed
 */
import mongoose from 'mongoose';
import { assertValidEnv, env } from '../src/config/env.js';
import { ROLES } from '../src/config/constants.js';
import { AuditLog, Campus, Department, Gateway, Screen, User } from '../src/models/index.js';
import { checkPassword } from '../src/utils/passwordPolicy.js';

async function upsert(Model, filter, values) {
  return Model.findOneAndUpdate(filter, { $set: values }, { upsert: true, new: true, runValidators: true, setDefaultsOnInsert: true });
}

async function main() {
  assertValidEnv();
  console.log(`[seed] Connecting to ${env.mongodbUri.replace(/\/\/[^@]*@/, '//***@')}`);
  await mongoose.connect(env.mongodbUri, { serverSelectionTimeoutMS: 8000 });
  await Promise.all([Campus, Department, Gateway, Screen, User, AuditLog].map((m) => m.syncIndexes()));

  const campus = await upsert(Campus, { code: 'MAIN' }, {
    name: 'Main Campus',
    displayName: process.env.SEED_COLLEGE_NAME || 'Main Campus',
    address: 'Demo address — update in Settings',
    timezone: env.collegeTimezone,
  });

  const [cse, ece, admin] = await Promise.all([
    upsert(Department, { campus: campus._id, code: 'CSE' }, { name: 'Computer Science & Engineering' }),
    upsert(Department, { campus: campus._id, code: 'ECE' }, { name: 'Electronics & Communication Engineering' }),
    upsert(Department, { campus: campus._id, code: 'ADMIN' }, { name: 'Administration' }),
  ]);

  const gateway = await upsert(Gateway, { name: 'Demo Simulated Gateway', campus: campus._id }, {
    location: 'Virtual — runs in the browser simulator',
    type: 'simulated',
    isSimulated: true,
    supportedAdapters: ['simulated'],
  });

  const demoScreen = (code, name, building, location, departments, dims, extra) => ({
    filter: { code },
    values: {
      name,
      ...extra,
      campus: campus._id,
      building,
      location,
      departments,
      dimensions: dims,
      controller: { brand: 'simulated', model: 'Browser simulator', protocol: 'simulated', connectionType: 'simulated', notes: 'DEMO RECORD — not a physical device' },
      displayStatus: 'active',
      gateway: gateway._id,
      integrationMode: 'simulated',
      isDemo: true,
      capabilities: { text: true, scrolling: true, image: true, video: true, displayConfirmation: false },
    },
  });

  const screens = [
    demoScreen('MAIN-GATE', 'Main Gate LED', 'Main Gate', 'Entrance arch, facing road', [admin._id], { widthPx: 384, heightPx: 96, pixelPitchMm: 10 }, { slug: 'main-gate', screenType: 'outdoor_led', orientation: 'landscape' }),
    demoScreen('CSE-DEPT', 'CSE Department LED', 'CSE Block', 'Ground floor lobby', [cse._id], { widthPx: 256, heightPx: 128, pixelPitchMm: 5 }, { slug: 'cse', screenType: 'scrolling_board', orientation: 'landscape' }),
    demoScreen('AUDITORIUM', 'Auditorium LED', 'Auditorium', 'Stage right wall', [admin._id, cse._id, ece._id], { widthPx: 1920, heightPx: 1080, pixelPitchMm: 2.5 }, { slug: 'auditorium', screenType: 'digital_notice', orientation: 'landscape' }),
  ];
  for (const s of screens) await upsert(Screen, s.filter, s.values);

  // Super Admin from env only.
  const email = process.env.SEED_SUPERADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.SEED_SUPERADMIN_PASSWORD || '';
  let adminUser = null;
  const problems = checkPassword(password, { email });
  if (!email || problems.length) {
    console.warn(`[seed] Skipping Super Admin: set SEED_SUPERADMIN_EMAIL and a valid SEED_SUPERADMIN_PASSWORD in .env (${problems.join('; ') || 'email missing'})`);
  } else {
    const existing = await User.findOne({ email });
    if (existing) {
      console.log(`[seed] Super Admin ${email} already exists — password NOT changed`);
      adminUser = existing;
    } else {
      adminUser = await User.create({
        name: process.env.SEED_SUPERADMIN_NAME || 'System Administrator',
        email,
        passwordHash: await User.hashPassword(password),
        role: ROLES.SUPER_ADMIN,
        campus: campus._id,
        department: admin._id,
      });
      console.log(`[seed] Created Super Admin ${email}`);
    }
  }

  await AuditLog.create({
    actor: null,
    actorRole: 'system',
    action: 'system.seed',
    entityType: 'System',
    message: 'Demo data seeded: 1 campus, 3 departments, 1 simulated gateway, 3 demo screens',
    metadata: { superAdminCreated: Boolean(adminUser) },
  });

  console.log('[seed] Done. Demo screens are SIMULATED — no physical LED is connected.');
}

main()
  .catch((err) => {
    console.error('[seed] Failed:', err.message);
    process.exitCode = 1;
  })
  .finally(() => mongoose.disconnect());
```

### `backend/scripts/gateway-agent-dev.js`

**Purpose:** NEW. Development gateway agent: authenticates, heartbeats, honestly answers NO_ADAPTER.

```javascript
/**
 * DEVELOPMENT gateway agent — exercises the gateway protocol WITHOUT any LED hardware.
 *
 * It connects to the backend exactly like the real Phase 8 agent will (outbound Socket.IO to
 * "/gateway", authenticated with the gateway's API key), sends heartbeats, and answers every
 * "gateway:publish" honestly:
 *     ack { received: true }   → the platform records "Gateway received"
 *     then reports  failed / NO_ADAPTER  ("no controller adapter installed")
 * It NEVER claims that a controller accepted or displayed anything, because there is no
 * controller adapter yet (adapters are written from a vendor's documented API in Phase 8).
 *
 * Usage (PowerShell, from backend/):
 *   $env:GATEWAY_ID="<id>"; $env:GATEWAY_KEY="<key from registration>"; node scripts/gateway-agent-dev.js
 * Optional: $env:API_ORIGIN="http://localhost:5000"
 */
import { io } from 'socket.io-client';

const ORIGIN = process.env.API_ORIGIN || 'http://localhost:5000';
const GATEWAY_ID = process.env.GATEWAY_ID;
const GATEWAY_KEY = process.env.GATEWAY_KEY;
if (!GATEWAY_ID || !GATEWAY_KEY) {
  console.error('Set GATEWAY_ID and GATEWAY_KEY');
  process.exit(1);
}

const socket = io(`${ORIGIN}/gateway`, {
  auth: { gatewayId: GATEWAY_ID, apiKey: GATEWAY_KEY },
  transports: ['websocket'],
  reconnectionDelayMax: 10000, // keeps retrying: survives backend restarts / network drops
});

socket.on('connect', () => console.log(`[agent] connected as gateway ${GATEWAY_ID}`));
socket.on('disconnect', (reason) => console.log(`[agent] disconnected (${reason}) — will reconnect`));
socket.on('connect_error', (err) => console.log(`[agent] connection refused: ${err?.data?.code || err.message}`));

setInterval(() => {
  if (socket.connected) socket.emit('gateway:heartbeat', { softwareVersion: 'dev-agent-0.5' }, () => {});
}, 30000);

socket.on('gateway:publish', (job, ack) => {
  const brand = job?.screen?.controller?.brand || 'unknown';
  console.log(`[agent] received "${job?.content?.title}" for screen ${job?.screen?.code} (controller: ${brand})`);
  ack({ received: true });
  // Honest outcome: no vendor adapter exists in this development agent.
  setTimeout(() => {
    socket.emit(
      'gateway:delivery',
      { logId: job.logId, state: 'failed', code: 'NO_ADAPTER', detail: `No controller adapter installed for "${brand}" (development agent)` },
      (res) => console.log(`[agent] reported failure → server: ${JSON.stringify(res)}`),
    );
  }, 300);
});

socket.on('gateway:clear', (job) => console.log(`[agent] clear requested for screen ${job?.screenId}`));
```

### `backend/scripts/verify-phase5-live.js`

**Purpose:** NEW. Live end-to-end check with simulated display pages and a simulated gateway.

```javascript
#!/usr/bin/env node
/**
 * Phase 5 LIVE check against a RUNNING backend (real MongoDB, real Socket.IO).
 * Simulates several display pages and a gateway agent with socket.io-client, then exercises
 * publishing end to end. Run through verify-phase5.ps1, or directly:
 *
 *   $env:VERIFY_API='http://localhost:5000'; $env:SEED_DEMO_PASSWORD='…'; $env:VERIFY_ADMIN_PASSWORD='…'
 *   node scripts/verify-phase5-live.js
 *
 * Needs: `npm run migrate:phase5`, `npm run seed`, `npm run seed:demo-users`, backend running.
 * It creates test announcements titled "[verify-phase5 …]", one test hardware screen (left
 * DISABLED afterwards) and one test gateway (left DISABLED afterwards). No physical hardware is
 * contacted: the "gateway" here is this script.
 */
import { io } from 'socket.io-client';

const BASE = (process.env.VERIFY_API || 'http://localhost:5000').replace(/\/api\/?$/, '').replace(/\/$/, '');
const API = `${BASE}/api`;
const DEMO_PW = process.env.SEED_DEMO_PASSWORD;
const ADMIN_EMAIL = process.env.VERIFY_ADMIN_EMAIL || 'admin@college.local';
const ADMIN_PW = process.env.VERIFY_ADMIN_PASSWORD;
const STAMP = new Date().toISOString().slice(11, 19).replace(/:/g, '');

let failures = 0;
const green = (s) => `\x1b[32m${s}\x1b[0m`;
const red = (s) => `\x1b[31m${s}\x1b[0m`;
const cyan = (s) => `\x1b[36m${s}\x1b[0m`;
const pass = (m) => console.log(`  ${green('[PASS]')} ${m}`);
const fail = (m) => {
  failures += 1;
  console.log(`  ${red('[FAIL]')} ${m}`);
};
const check = (label, cond, detail = '') => (cond ? pass(label) : fail(`${label} ${detail}`));
const section = (t) => console.log(`\n${cyan(t)}`);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const sockets = [];

async function call(method, path, { body, token, raw, headers = {} } = {}) {
  const h = { 'X-Requested-With': 'XMLHttpRequest', ...headers };
  if (token) h.Authorization = `Bearer ${token}`;
  let payload;
  if (raw) payload = raw;
  else if (body !== undefined) {
    h['Content-Type'] = 'application/json';
    payload = JSON.stringify(body);
  }
  try {
    const res = await fetch(`${API}${path}`, { method, headers: h, body: payload });
    const text = await res.text();
    let json = null;
    try {
      json = JSON.parse(text);
    } catch {
      // not JSON
    }
    return { status: res.status, body: json };
  } catch (err) {
    return { status: 0, body: { error: { code: 'NETWORK', message: err.message } } };
  }
}
const code = (r) => r.body?.error?.code || '';
const expect = (label, r, status, errCode) =>
  check(`${label} -> ${status}${errCode ? ` ${errCode}` : ''}`, r.status === status && (!errCode || code(r) === errCode), `(got ${r.status} ${code(r)} ${r.body?.error?.message || ''})`);

function ist(hours) {
  const d = new Date(Date.now() + (hours + 5.5) * 3600e3);
  return d.toISOString().slice(0, 16);
}

function once(sock, event, predicate = () => true, ms = 6000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      sock.off(event, handler);
      reject(new Error(`timed out waiting for ${event}`));
    }, ms);
    function handler(p) {
      if (!predicate(p)) return;
      clearTimeout(timer);
      sock.off(event, handler);
      resolve(p);
    }
    sock.on(event, handler);
  });
}

/** A simulated display page: renders (here: records) and acknowledges like the browser page does. */
function openDisplay(ident, key) {
  const sock = io(`${BASE}/display`, { auth: { screen: ident, key }, transports: ['websocket'], reconnection: false, forceNew: true });
  sockets.push(sock);
  sock.received = [];
  sock.syncs = [];
  sock.on('display:sync', (feed) => sock.syncs.push(feed));
  sock.on('display:content', (item, ack) => {
    sock.received.push(item);
    ack({ accepted: true, rendered: true, receiver: 'verify-phase5-live' });
  });
  return sock;
}

async function waitDelivery(token, id, states, ms = 8000) {
  const end = Date.now() + ms;
  let last = null;
  while (Date.now() < end) {
    const r = await call('GET', `/display/deliveries?limit=50`, { token });
    last = (r.body?.data || []).find((d) => d._id === id);
    if (last && states.includes(last.state)) return last;
    await wait(250);
  }
  return last;
}

async function main() {
  if (!DEMO_PW) {
    console.error('Set SEED_DEMO_PASSWORD (and VERIFY_ADMIN_PASSWORD for the gateway checks).');
    process.exit(2);
  }

  section('0. Backend and accounts');
  const h = await call('GET', '/health');
  if (h.status !== 200 || h.body?.data?.database !== 'connected') {
    fail(`backend/database not ready at ${API} (status ${h.status})`);
    process.exit(1);
  }
  pass('backend and database are up');
  const tok = {};
  for (const [k, email] of Object.entries({ staff: 'staff@college.local', principal: 'principal@college.local', operator: 'operator@college.local', viewer: 'viewer@college.local' })) {
    const r = await call('POST', '/auth/login', { body: { email, password: DEMO_PW } });
    if (r.status !== 200) {
      fail(`${k} login (${r.status}) — run "npm run seed:demo-users"`);
      process.exit(1);
    }
    tok[k] = r.body.data.accessToken;
  }
  if (ADMIN_PW) {
    const r = await call('POST', '/auth/login', { body: { email: ADMIN_EMAIL, password: ADMIN_PW } });
    if (r.status === 200) tok.admin = r.body.data.accessToken;
    else fail(`admin login (${r.status}) — gateway checks will be skipped`);
  }
  pass(`signed in: ${Object.keys(tok).join(', ')}`);

  section('1. Multiple simulated screens');
  const list = (await call('GET', '/screens?limit=100&integrationMode=simulated', { token: tok.operator })).body?.data || [];
  const bySlug = Object.fromEntries(list.map((s) => [s.slug, s]));
  const gate = bySlug['main-gate'];
  const cse = bySlug.cse;
  const aud = bySlug.auditorium;
  if (!gate || !cse || !aud) {
    fail('seeded screens main-gate / cse / auditorium not found — run "npm run migrate:phase5" and "npm run seed"');
    process.exit(1);
  }
  pass('main-gate, cse and auditorium are registered simulated screens');
  for (const s of [gate, cse, aud]) {
    const f = await call('GET', `/display/screens/${s.slug}`);
    if (s.hasDisplayKey) check(`/display/${s.slug} without its key is refused`, f.status === 404);
    else check(`/display/${s.slug} feed is public and marked simulation`, f.status === 200 && f.body.data.mode === 'simulation');
  }
  expect('unknown display slug', await call('GET', '/display/screens/no-such-screen'), 404);
  if ([gate, cse].some((s) => s.hasDisplayKey)) {
    fail('main-gate/cse have display keys — remove them for this check (Screen details → Remove key)');
    process.exit(1);
  }

  const dGate = openDisplay('main-gate');
  const dCse = openDisplay('cse');
  await Promise.all([once(dGate, 'connect'), once(dCse, 'connect')]);
  await wait(300);
  check('display pages connect over Socket.IO and receive display:sync', dGate.syncs.length > 0 && dCse.syncs.length > 0);
  const bad = openDisplay('no-such-screen');
  const err = await once(bad, 'connect_error').catch(() => null);
  check('unknown display page is refused by the socket', err?.data?.code === 'DISPLAY_NOT_FOUND');
  const st = (await call('GET', `/screens/${gate._id}/status`, { token: tok.operator })).body?.data;
  check('main-gate shows ≥1 live receiver and online', st?.liveReceivers >= 1 && st?.connectionStatus === 'online', JSON.stringify({ r: st?.liveReceivers, c: st?.connectionStatus }));

  section('2. Workflow: staff creates → principal approves → operator publishes');
  async function approvedAnnouncement(name, extra = {}, creator = 'staff', targets = [gate._id, cse._id, aud._id]) {
    const body = { title: `[verify-phase5 ${STAMP}] ${name}`, category: 'general', content: { text: `Phase 5 check: ${name}` }, targetScreens: targets, startAt: ist(-0.05), endAt: ist(48), ...extra };
    const c = await call('POST', '/announcements', { body, token: tok[creator] });
    if (c.status !== 201) {
      fail(`create "${name}" -> ${c.status} ${code(c)} ${c.body?.error?.message || ''}`);
      return null;
    }
    const id = c.body.data._id;
    const s = await call('POST', `/announcements/${id}/submit`, { token: tok[creator] });
    if (s.status !== 200) {
      fail(`submit "${name}" -> ${s.status} ${code(s)}`);
      return null;
    }
    return id;
  }
  const scrollId = await approvedAnnouncement('scrolling', { contentType: 'scrolling_text', displaySettings: { animation: 'scroll_left', scrollSpeed: 6, fontFamily: 'led_mono' } });
  expect('operator publishes a PENDING announcement', await call('POST', '/display/publish', { body: { announcementId: scrollId, screenIds: [gate._id] }, token: tok.operator }), 409);
  expect('principal approves', await call('POST', `/approvals/${scrollId}/approve`, { body: {}, token: tok.principal }), 200);
  expect('viewer cannot publish', await call('POST', '/display/publish', { body: { announcementId: scrollId, screenIds: [gate._id] }, token: tok.viewer }), 403);
  expect('staff cannot publish', await call('POST', '/display/publish', { body: { announcementId: scrollId, screenIds: [gate._id] }, token: tok.staff }), 403);
  expect('no token cannot publish', await call('POST', '/display/publish', { body: { announcementId: scrollId, screenIds: [gate._id] } }), 401);

  const pub = await call('POST', '/display/publish', { body: { announcementId: scrollId, screenIds: [gate._id, cse._id, aud._id] }, token: tok.operator });
  expect('operator publishes to 3 screens', pub, 200);
  const deliveries = pub.body?.data?.deliveries || [];
  const dOf = (screenId) => deliveries.find((d) => d.screen?._id === String(screenId));
  for (const [name, s] of [['main-gate', gate], ['cse', cse]]) {
    const d = dOf(s._id);
    check(`${name}: Display confirmed (simulated)`, d?.state === 'display_confirmed' && d?.isSimulated && /simulated/i.test(d.stateLabel), `${d?.state} ${d?.stateLabel}`);
  }
  const da = dOf(aud._id);
  check(
    `auditorium (page ${da?.state === 'display_confirmed' ? 'open in a browser' : 'not open'}): ${da?.stateLabel}`,
    ['display_confirmed', 'unknown'].includes(da?.state),
    '(expected display_confirmed if a browser has /display/auditorium open, otherwise unknown — never "confirmed" without a page)',
  );
  check('display pages received the scrolling item', dGate.received.some((i) => i.announcementId === scrollId && i.contentType === 'scrolling_text'));
  const annNow = (await call('GET', `/announcements/${scrollId}`, { token: tok.operator })).body?.data;
  check('announcement status is now published', annNow?.status === 'published', annNow?.status);

  section('3. Static text, image and video');
  const staticId = await approvedAnnouncement('static', { contentType: 'static_text', template: 'exam_notice', displaySettings: { animation: 'none', textAlign: 'center', transition: 'fade' } });
  await call('POST', `/approvals/${staticId}/approve`, { body: {}, token: tok.principal });
  const ps = await call('POST', '/display/publish', { body: { announcementId: staticId, screenIds: [gate._id] }, token: tok.operator });
  check('static text confirmed on main-gate (simulated)', ps.body?.data?.deliveries?.[0]?.state === 'display_confirmed');
  check('static item carries its template', dGate.received.some((i) => i.announcementId === staticId && i.template === 'exam_notice'));

  const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(64, 7)]);
  const MP4 = Buffer.concat([Buffer.from([0, 0, 0, 0x20]), Buffer.from('ftypisom'), Buffer.alloc(64, 1)]);
  const up = (buf, type, name, token = tok.staff) => call('POST', '/media', { raw: buf, token, headers: { 'Content-Type': type, 'X-File-Name': encodeURIComponent(name) } });
  expect('an EXE renamed to .png is rejected', await up(Buffer.concat([Buffer.from('MZ'), Buffer.alloc(64)]), 'image/png', 'evil.png'), 415, 'UNSUPPORTED_MEDIA');
  expect('viewer cannot upload media', await up(PNG, 'image/png', 'x.png', tok.viewer), 403);
  const img = await up(PNG, 'image/png', 'notice.png');
  expect('staff uploads an image', img, 201);
  const vid = await up(MP4, 'video/mp4', 'clip.mp4');
  expect('staff uploads a video', vid, 201);
  const imgId = await approvedAnnouncement('image', { contentType: 'image', content: { text: 'caption', media: img.body?.data?._id } });
  const vidId = await approvedAnnouncement('video', { contentType: 'video', content: { text: '', media: vid.body?.data?._id } });
  for (const [label, id] of [['image', imgId], ['video', vidId]]) {
    await call('POST', `/approvals/${id}/approve`, { body: {}, token: tok.principal });
    const r = await call('POST', '/display/publish', { body: { announcementId: id, screenIds: [cse._id] }, token: tok.operator });
    check(`${label} confirmed on cse (simulated)`, r.body?.data?.deliveries?.[0]?.state === 'display_confirmed');
    const item = dCse.received.find((i) => i.announcementId === id);
    check(`${label} item has a signed media URL`, Boolean(item?.media?.url && /sig=/.test(item.media.url)));
    if (item?.media?.url) {
      const f = await fetch(`${BASE}${item.media.url}`);
      check(`${label} file is served to the display page`, f.status === 200);
    }
  }
  // Media that is NOT on any display needs a valid signature.
  const priv = await up(PNG, 'image/png', 'private.png');
  const privUrl = priv.body?.data?.url;
  if (privUrl) {
    const okRes = await fetch(`${BASE}${privUrl}`);
    check('unpublished upload: signed URL works', okRes.status === 200, `(got ${okRes.status})`);
    const forged = await fetch(`${BASE}${privUrl.replace(/sig=[^&]+/, 'sig=forged')}`);
    check('unpublished upload: forged signature refused', forged.status === 404 || forged.status === 403, `(got ${forged.status})`);
    const bare = await fetch(`${BASE}/api/media/${priv.body.data._id}/file`);
    check('unpublished upload: no signature refused', bare.status === 404 || bare.status === 403, `(got ${bare.status})`);
  }

  section('4. Unauthorized targets');
  const otherId = await approvedAnnouncement('cse only', {}, 'staff', [cse._id]);
  await call('POST', `/approvals/${otherId}/approve`, { body: {}, token: tok.principal });
  expect('publishing to a screen the Principal did not approve', await call('POST', '/display/publish', { body: { announcementId: otherId, screenIds: [gate._id] }, token: tok.operator }), 409, 'SCREEN_NOT_APPROVED');

  section('5. Screen disconnection and reconnection');
  dCse.disconnect();
  await wait(500);
  const off = await call('POST', '/display/publish', { body: { announcementId: otherId, screenIds: [cse._id] }, token: tok.operator });
  const dOff = off.body?.data?.deliveries?.[0];
  check('no display page open → Unknown, not confirmed', dOff?.state === 'unknown' || dOff?.state === 'display_confirmed', `${dOff?.state} ${dOff?.errorMessage || ''}`);
  if (dOff?.state === 'display_confirmed') console.log('    (a browser tab with /display/cse is open, so it confirmed — close it to see Unknown)');
  const stOff = (await call('GET', `/screens/${cse._id}/status`, { token: tok.operator })).body?.data;
  if (dOff?.state === 'unknown') check('cse shows offline after the page closed', stOff?.connectionStatus === 'offline', stOff?.connectionStatus);
  const dCse2 = openDisplay('cse');
  await once(dCse2, 'connect');
  const sync = await once(dCse2, 'display:sync', () => true, 4000).catch(() => dCse2.syncs[0]);
  check('reconnected page gets the full approved playlist', Boolean(sync?.playlist?.some((i) => i.announcementId === otherId)));
  if (dOff?.state === 'unknown') {
    const rt = await call('POST', `/display/deliveries/${dOff._id}/retry`, { token: tok.operator });
    check('retry after reconnection → Display confirmed (simulated)', rt.body?.data?.state === 'display_confirmed', `${rt.status} ${rt.body?.data?.state}`);
  }
  expect('staff cannot retry deliveries', await call('POST', `/display/deliveries/${dOff?._id}/retry`, { token: tok.staff }), 403);

  section('6. Gateway (no physical hardware — this script plays the gateway)');
  if (!tok.admin) {
    console.log('    skipped: set VERIFY_ADMIN_PASSWORD to run the gateway checks');
  } else {
    const reg = await call('POST', '/gateways', { body: { name: `[verify-phase5 ${STAMP}] gateway`, location: 'test' }, token: tok.admin });
    expect('Super Admin registers a gateway', reg, 201);
    expect('operator cannot register gateways', await call('POST', '/gateways', { body: { name: 'nope' }, token: tok.operator }), 403);
    const gw = reg.body?.data?.gateway;
    const apiKey = reg.body?.data?.apiKey;
    const listed = await call('GET', '/gateways', { token: tok.operator });
    check('the API key is never listed again', !JSON.stringify(listed.body).includes(apiKey));
    const hwScreen = await call('POST', '/screens', {
      token: tok.admin,
      body: {
        name: `[verify-phase5 ${STAMP}] physical`,
        code: `VP5-${STAMP}`,
        slug: `vp5-${STAMP}`,
        integrationMode: 'hardware',
        gateway: gw?._id,
        dimensions: { widthPx: 384, heightPx: 96 },
        controller: { brand: 'unknown', protocol: 'unknown', connectionType: 'lan' },
      },
    });
    expect('Super Admin registers a hardware screen record', hwScreen, 201);
    expect('operator cannot register screens', await call('POST', '/screens', { token: tok.operator, body: { name: 'x', code: 'XX-1', dimensions: { widthPx: 64, heightPx: 32 } } }), 403);
    const hwId = hwScreen.body?.data?._id;
    check('new hardware screen is "unknown" (nothing verified yet)', hwScreen.body?.data?.connectionStatus === 'unknown');

    const hwAnn = await approvedAnnouncement('hardware', {}, 'admin', [hwId]);
    await call('POST', `/approvals/${hwAnn}/approve`, { body: {}, token: tok.principal });
    const offline = await call('POST', '/display/publish', { body: { announcementId: hwAnn, screenIds: [hwId] }, token: tok.operator });
    const dOffline = offline.body?.data?.deliveries?.[0];
    check('gateway not connected → Failed (GATEWAY_OFFLINE)', dOffline?.state === 'failed' && dOffline?.errorCode === 'GATEWAY_OFFLINE', `${dOffline?.state} ${dOffline?.errorCode}`);

    const badGw = io(`${BASE}/gateway`, { auth: { gatewayId: gw?._id, apiKey: 'gk_wrong' }, transports: ['websocket'], reconnection: false, forceNew: true });
    sockets.push(badGw);
    const e = await once(badGw, 'connect_error').catch(() => null);
    check('gateway with a wrong key is refused', e?.data?.code === 'GATEWAY_AUTH_FAILED');

    // A gateway that receives the job but disconnects before the controller answers.
    const g = io(`${BASE}/gateway`, { auth: { gatewayId: gw?._id, apiKey }, transports: ['websocket'], reconnection: false, forceNew: true });
    sockets.push(g);
    g.on('gateway:publish', (_job, ack) => {
      ack({ received: true });
      setTimeout(() => g.disconnect(), 300);
    });
    await once(g, 'connect');
    const on = await call('POST', '/display/publish', { body: { announcementId: hwAnn, screenIds: [hwId] }, token: tok.operator });
    const dOn = on.body?.data?.deliveries?.[0];
    check('gateway connected → "Gateway received" (not displayed)', dOn?.state === 'gateway_received' && !dOn?.isSimulated, `${dOn?.state}`);
    const after = await waitDelivery(tok.operator, dOn?._id, ['unknown']);
    check('gateway disconnected before confirming → Unknown', after?.state === 'unknown', `${after?.state}`);

    // Cleanup: disable the test screen and gateway (history is kept; it cannot be deleted).
    await call('PUT', `/screens/${hwId}`, { token: tok.admin, body: { displayStatus: 'disabled' } });
    await call('PUT', `/gateways/${gw?._id}`, { token: tok.admin, body: { isActive: false } });
    pass('test hardware screen and gateway disabled');
  }

  section('7. Removal and history');
  const content = (await call('GET', `/screens/${gate._id}`, { token: tok.operator })).body?.data?.activeContent || [];
  const mine = content.filter((c) => c.title?.includes(`[verify-phase5 ${STAMP}]`));
  for (const c of mine) await call('DELETE', `/display/content/${c.id}`, { token: tok.operator });
  const after = (await call('GET', `/screens/${gate._id}`, { token: tok.operator })).body?.data?.activeContent || [];
  check('test items removed from main-gate', !after.some((c) => c.title?.includes(`[verify-phase5 ${STAMP}]`)));
  const hist = await call('GET', `/screens/${gate._id}/history?limit=50`, { token: tok.operator });
  check('display history keeps every attempt', (hist.body?.data || []).filter((d) => d.announcement?.title?.includes(STAMP)).length >= 2);
  expect('viewer cannot read display history', await call('GET', `/screens/${gate._id}/history`, { token: tok.viewer }), 403);
  for (const c of ((await call('GET', `/screens/${cse._id}`, { token: tok.operator })).body?.data?.activeContent || []).filter((x) => x.title?.includes(STAMP))) {
    await call('DELETE', `/display/content/${c.id}`, { token: tok.operator });
  }
  for (const c of ((await call('GET', `/screens/${aud._id}`, { token: tok.operator })).body?.data?.activeContent || []).filter((x) => x.title?.includes(STAMP))) {
    await call('DELETE', `/display/content/${c.id}`, { token: tok.operator });
  }

  for (const s of sockets) s.disconnect();
  console.log(failures ? red(`\n${failures} check(s) FAILED`) : green('\nAll Phase 5 live checks passed'));
  process.exit(failures ? 1 : 0);
}

main().catch((err) => {
  console.error(red(`Unexpected error: ${err.stack || err.message}`));
  for (const s of sockets) s.disconnect();
  process.exit(1);
});
```

---

## Backend — tests

### `backend/tests/displayPolicy.test.js`

**Purpose:** NEW. 19 pure tests for display rules.

```javascript
// Pure unit tests for the display engine rules — no database needed.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  buildPlaylist,
  canAdvanceDelivery,
  deliveryLabel,
  mediaMatchesContent,
  publishTargetsDenial,
  screenPublishDenial,
  slugify,
  SLUG_REGEX,
  sniffMediaType,
} from '../src/services/displayPolicy.js';

const NOW = new Date('2026-12-08T10:00:00Z');
const h = (n) => new Date(NOW.getTime() + n * 3600e3);
const item = (title, over = {}) => ({
  title,
  status: 'active',
  startAt: h(-1),
  endAt: h(5),
  publishedAt: h(-2),
  snapshot: { priority: 'normal', isEmergency: false, ...(over.snapshot || {}) },
  ...over,
});
const titles = (list) => list.map((c) => c.title);

describe('playlist: what a screen shows right now', () => {
  it('plays only active items inside their window', () => {
    const p = buildPlaylist(
      [
        item('live'),
        item('future', { startAt: h(2) }),
        item('ended', { endAt: h(-0.5) }),
        item('removed', { status: 'removed' }),
        item('no window', { startAt: null, endAt: null }),
      ],
      NOW,
    );
    assert.deepEqual(titles(p.nowPlaying).sort(), ['live', 'no window']);
    assert.deepEqual(titles(p.upcoming), ['future']);
  });

  it('starts exactly at startAt and stops exactly at endAt', () => {
    assert.equal(buildPlaylist([item('x', { startAt: NOW })], NOW).nowPlaying.length, 1);
    assert.equal(buildPlaylist([item('x', { endAt: NOW })], NOW).nowPlaying.length, 0);
  });

  it('orders by priority, then most recent publication', () => {
    const p = buildPlaylist(
      [
        item('normal-old', { publishedAt: h(-5) }),
        item('high', { snapshot: { priority: 'high' } }),
        item('normal-new', { publishedAt: h(-0.1) }),
        item('low', { snapshot: { priority: 'low' } }),
      ],
      NOW,
    );
    assert.deepEqual(titles(p.nowPlaying), ['high', 'normal-new', 'normal-old', 'low']);
  });

  it('an active emergency overrides all normal content', () => {
    const p = buildPlaylist([item('normal'), item('fire', { snapshot: { isEmergency: true, priority: 'emergency' } })], NOW);
    assert.deepEqual(titles(p.nowPlaying), ['fire']);
    assert.equal(p.emergencyOverride, true);
  });

  it('a future emergency does not override yet', () => {
    const p = buildPlaylist([item('normal'), item('drill', { startAt: h(1), snapshot: { isEmergency: true } })], NOW);
    assert.deepEqual(titles(p.nowPlaying), ['normal']);
    assert.equal(p.emergencyOverride, false);
  });

  it('upcoming is limited to the look-ahead window and sorted by start', () => {
    const p = buildPlaylist([item('in 30h', { startAt: h(30), endAt: h(40) }), item('in 3h', { startAt: h(3) }), item('in 1h', { startAt: h(1) })], NOW);
    assert.deepEqual(titles(p.upcoming), ['in 1h', 'in 3h']);
  });
});

describe('delivery states move forward only, on evidence', () => {
  it('normal progression', () => {
    assert.ok(canAdvanceDelivery('queued', 'gateway_received'));
    assert.ok(canAdvanceDelivery('gateway_received', 'accepted_by_controller'));
    assert.ok(canAdvanceDelivery('accepted_by_controller', 'display_confirmed'));
    assert.ok(canAdvanceDelivery('queued', 'display_confirmed')); // a combined acknowledgement
  });

  it('never moves backwards or repeats', () => {
    assert.equal(canAdvanceDelivery('accepted_by_controller', 'gateway_received'), false);
    assert.equal(canAdvanceDelivery('gateway_received', 'queued'), false);
    assert.equal(canAdvanceDelivery('queued', 'queued'), false);
  });

  it('failed and display_confirmed are final for an attempt', () => {
    for (const to of ['queued', 'gateway_received', 'accepted_by_controller', 'display_confirmed', 'unknown']) {
      assert.equal(canAdvanceDelivery('failed', to), false, `failed → ${to}`);
    }
    assert.equal(canAdvanceDelivery('display_confirmed', 'failed'), false);
  });

  it('unknown can be resolved by a late acknowledgement or a failure', () => {
    assert.ok(canAdvanceDelivery('unknown', 'accepted_by_controller'));
    assert.ok(canAdvanceDelivery('unknown', 'display_confirmed'));
    assert.ok(canAdvanceDelivery('unknown', 'failed'));
    assert.equal(canAdvanceDelivery('unknown', 'queued'), false);
  });

  it('rejects made-up states', () => {
    assert.equal(canAdvanceDelivery('queued', 'shown_on_led'), false);
  });

  it('simulated deliveries are always labelled as simulated', () => {
    assert.equal(deliveryLabel('display_confirmed', true), 'Display confirmed (simulated)');
    assert.equal(deliveryLabel('gateway_received', false), 'Gateway received');
  });
});

describe('publishing rules', () => {
  const A = 'aaaaaaaaaaaaaaaaaaaaaaaa';
  const B = 'bbbbbbbbbbbbbbbbbbbbbbbb';
  const C = 'cccccccccccccccccccccccc';
  const ann = { targetScreens: [{ _id: A }, B] };

  it('only screens approved for the announcement can be selected', () => {
    assert.equal(publishTargetsDenial(ann, [A]), null);
    assert.equal(publishTargetsDenial(ann, [A, B]), null);
    assert.equal(publishTargetsDenial(ann, [A, C]).code, 'SCREEN_NOT_APPROVED');
  });

  it('at least one screen must be selected', () => {
    assert.equal(publishTargetsDenial(ann, []).statusCode, 400);
    assert.equal(publishTargetsDenial(ann, undefined).statusCode, 400);
  });

  it('screens under maintenance or disabled cannot receive content', () => {
    assert.equal(screenPublishDenial({ name: 'Gate', displayStatus: 'active' }), null);
    assert.equal(screenPublishDenial({ name: 'Gate', displayStatus: 'maintenance' }).code, 'SCREEN_UNAVAILABLE');
    assert.equal(screenPublishDenial({ name: 'Gate', displayStatus: 'disabled' }).code, 'SCREEN_UNAVAILABLE');
    assert.equal(screenPublishDenial({ name: 'Gate', isActive: false }).statusCode, 404);
    assert.equal(screenPublishDenial(null).statusCode, 404);
  });

  it('media kind must match the content type', () => {
    assert.ok(mediaMatchesContent('image', { kind: 'image' }));
    assert.equal(mediaMatchesContent('image', { kind: 'video' }), false);
    assert.equal(mediaMatchesContent('video', null), false);
    assert.ok(mediaMatchesContent('scrolling_text', null));
  });
});

describe('media validation by file content (magic bytes)', () => {
  const bytes = (...parts) => Buffer.concat(parts.map((p) => (typeof p === 'string' ? Buffer.from(p, 'latin1') : Buffer.from(p))));
  const pad = Buffer.alloc(16);

  it('recognises real images and videos', () => {
    assert.equal(sniffMediaType(bytes([0x89], 'PNG', [0x0d, 0x0a, 0x1a, 0x0a], pad)), 'image/png');
    assert.equal(sniffMediaType(bytes([0xff, 0xd8, 0xff, 0xe0], pad)), 'image/jpeg');
    assert.equal(sniffMediaType(bytes('GIF89a', pad)), 'image/gif');
    assert.equal(sniffMediaType(bytes('RIFF', [0, 0, 0, 0], 'WEBP', pad)), 'image/webp');
    assert.equal(sniffMediaType(bytes([0, 0, 0, 0x20], 'ftypisom', pad)), 'video/mp4');
    assert.equal(sniffMediaType(bytes([0x1a, 0x45, 0xdf, 0xa3], pad)), 'video/webm');
  });

  it('rejects executables, scripts and markup even if renamed', () => {
    assert.equal(sniffMediaType(bytes('MZ', [0x90, 0], pad)), null); // Windows .exe
    assert.equal(sniffMediaType(bytes([0x7f], 'ELF', pad)), null); // Linux binary
    assert.equal(sniffMediaType(bytes('<svg xmlns="http://www.w3.org/2000/svg">')), null);
    assert.equal(sniffMediaType(bytes('<!DOCTYPE html><script>')), null);
    assert.equal(sniffMediaType(bytes('#!/bin/sh\nrm -rf /tmp')), null);
    assert.equal(sniffMediaType(bytes([0, 0, 0, 0x20], 'ftypqt  ', pad)), null); // QuickTime
    assert.equal(sniffMediaType(Buffer.alloc(4)), null);
  });
});

describe('display slugs', () => {
  it('turns codes into URL-safe slugs', () => {
    assert.equal(slugify('MAIN-GATE'), 'main-gate');
    assert.equal(slugify('  CSE Dept LED #1 '), 'cse-dept-led-1');
    assert.ok(SLUG_REGEX.test('auditorium'));
    assert.equal(SLUG_REGEX.test('-bad-'), false);
    assert.equal(SLUG_REGEX.test('Has Space'), false);
  });
});
```

### `backend/tests/display.test.js`

**Purpose:** NEW. 37 integration tests: real HTTP + Socket.IO + in-memory MongoDB.

```javascript
// Phase 5: screens, media, display engine, publishing, gateways — real HTTP + Socket.IO + in-memory MongoDB.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import { io as connect } from 'socket.io-client';
import request from 'supertest';

// Uploads go to a temp folder for this test run (read by env.js at import time).
process.env.UPLOAD_DIR = await fs.mkdtemp(path.join(os.tmpdir(), 'scl-uploads-'));

const { createApp } = await import('../src/app.js');
const { Announcement, AuditLog, Campus, Department, DisplayContent, Gateway, PublishingLog, Screen } = await import('../src/models/index.js');
const { runDisplaySchedule } = await import('../src/services/ledService.js');
const { signAccessToken } = await import('../src/services/tokenService.js');
const { closeSocket } = await import('../src/socket/index.js');
const { initRealtime } = await import('../src/socket/realtime.js');
const { bearer, createUser, startDb, stopDb } = await import('./helpers/testUtils.js');

let server;
let url;
const u = {};
const s = {};
const sockets = [];
let simGateway;

// ---------------------------------------------------------------- helpers
const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(64, 7)]);
const MP4 = Buffer.concat([Buffer.from([0, 0, 0, 0x20]), Buffer.from('ftypisom'), Buffer.alloc(64, 1)]);
const EXE = Buffer.concat([Buffer.from('MZ'), Buffer.alloc(64, 0)]);

function track(sock) {
  sockets.push(sock);
  return sock;
}

/** A simulated display page that renders and acknowledges everything it receives. */
function openDisplay(screen, { key, ack = { accepted: true, rendered: true } } = {}) {
  const sock = track(connect(`${url}/display`, { auth: { screen, key }, transports: ['websocket'], reconnection: false, forceNew: true }));
  sock.screen = screen;
  sock.received = [];
  sock.on('display:content', (item, cb) => {
    sock.received.push(item);
    if (ack) cb(ack);
  });
  return sock;
}

function userSocket(user) {
  return track(connect(url, { auth: { token: signAccessToken(user) }, transports: ['websocket'], reconnection: false, forceNew: true }));
}

function once(sock, event, predicate = () => true, ms = 4000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      sock.off(event, handler);
      reject(new Error(`Timed out waiting for "${event}"`));
    }, ms);
    function handler(payload) {
      if (!predicate(payload)) return;
      clearTimeout(timer);
      sock.off(event, handler);
      resolve(payload);
    }
    sock.on(event, handler);
  });
}

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

/** Close every display page opened for a screen (so earlier pages cannot answer for it). */
async function closeDisplays(screen) {
  for (const sock of sockets) if (sock.screen === screen && sock.connected) sock.disconnect();
  await wait(150);
}

let seq = 0;
async function approved(over = {}) {
  seq += 1;
  return Announcement.create({
    title: `Display test ${seq}`,
    content: { text: `Message ${seq}` },
    category: 'general',
    createdBy: u.staff._id,
    status: 'approved',
    approvedBy: u.principal._id,
    approvedAt: new Date(),
    targetScreens: [s.simA._id, s.simB._id, s.keyed._id, s.maint._id],
    startAt: new Date(Date.now() - 3600e3),
    endAt: new Date(Date.now() + 48 * 3600e3),
    ...over,
  });
}

const publish = (user, announcementId, screenIds) =>
  request(server).post('/api/display/publish').set(bearer(user)).send({ announcementId: String(announcementId), screenIds: screenIds.map(String) });

async function waitForLogState(logId, state, ms = 3000) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    const log = await PublishingLog.findById(logId).lean();
    if (log?.state === state) return log;
    await wait(50);
  }
  return PublishingLog.findById(logId).lean();
}

// ---------------------------------------------------------------- setup
before(async () => {
  await startDb();
  server = http.createServer(createApp());
  initRealtime(server);
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  url = `http://127.0.0.1:${server.address().port}`;

  const campus = await Campus.create({ name: 'Test College', code: 'TC', displayName: 'Test College of Engineering' });
  const cse = await Department.create({ name: 'CSE', code: 'CSE', campus: campus._id });
  simGateway = await Gateway.create({ name: 'Simulated gateway', campus: campus._id, isSimulated: true, type: 'simulated' });
  const sim = (code, slug, extra = {}) =>
    Screen.create({ name: `${code} LED`, code, slug, campus: campus._id, departments: [cse._id], gateway: simGateway._id, dimensions: { widthPx: 384, heightPx: 96 }, ...extra });
  s.simA = await sim('SIM-A', 'sim-a', { screenType: 'outdoor_led' });
  s.simB = await sim('SIM-B', 'sim-b', { screenType: 'scrolling_board' });
  s.keyed = await sim('SIM-KEY', 'sim-key');
  s.maint = await sim('SIM-MAINT', 'sim-maint', { displayStatus: 'maintenance' });

  u.admin = await createUser({ role: 'super_admin', email: 'admin@d.local' });
  u.principal = await createUser({ role: 'principal', email: 'principal@d.local' });
  u.staff = await createUser({ role: 'staff', email: 'staff@d.local', department: cse._id, campus: campus._id });
  u.operator = await createUser({ role: 'led_operator', email: 'operator@d.local' });
  u.viewer = await createUser({ role: 'viewer', email: 'viewer@d.local' });
});

after(async () => {
  for (const sock of sockets) sock.disconnect();
  await closeSocket();
  await stopDb();
  await fs.rm(process.env.UPLOAD_DIR, { recursive: true, force: true });
});

// ================================================================= screen management
describe('screen registration (Super Admin only)', () => {
  const body = (over = {}) => ({
    name: 'Library Notice Board',
    code: 'LIB-01',
    building: 'Library',
    location: 'Entrance',
    screenType: 'digital_notice',
    orientation: 'portrait',
    dimensions: { widthPx: 1080, heightPx: 1920, pixelPitchMm: 2.5 },
    controller: { brand: 'simulated', model: 'Browser simulator', protocol: 'simulated' },
    ...over,
  });

  it('Super Admin registers a screen; slug and simulated gateway are filled in', async () => {
    const res = await request(server).post('/api/screens').set(bearer(u.admin)).send(body()).expect(201);
    assert.equal(res.body.data.slug, 'lib-01');
    assert.equal(res.body.data.displayUrl, '/display/lib-01');
    assert.equal(res.body.data.integrationMode, 'simulated');
    assert.equal(res.body.data.dimensions.pixelPitchMm, 2.5);
    assert.equal(res.body.data.gateway.isSimulated, true);
    assert.equal(res.body.data.isDemo, false);
    assert.ok(await AuditLog.exists({ action: 'screen.register', entityId: res.body.data._id }));
  });

  it('staff, operator, principal and viewer cannot register screens', async () => {
    for (const who of ['staff', 'operator', 'principal', 'viewer']) {
      await request(server).post('/api/screens').set(bearer(u[who])).send(body({ code: `X-${who}`.toUpperCase().slice(0, 20) })).expect(403);
    }
  });

  it('validates input: duplicates, sizes, slugs, unknown fields', async () => {
    await request(server).post('/api/screens').set(bearer(u.admin)).send(body()).expect(409);
    await request(server).post('/api/screens').set(bearer(u.admin)).send(body({ code: 'BAD-1', dimensions: { widthPx: 2, heightPx: 96 } })).expect(400);
    await request(server).post('/api/screens').set(bearer(u.admin)).send(body({ code: 'BAD-2', slug: 'Not A Slug' })).expect(400);
    await request(server).post('/api/screens').set(bearer(u.admin)).send(body({ code: 'BAD-3', isDemo: true })).expect(400);
  });

  it('a hardware screen needs a physical gateway and a real controller brand', async () => {
    const r = await request(server).post('/api/screens').set(bearer(u.admin)).send(body({ code: 'HW-X', integrationMode: 'hardware', controller: { brand: 'novastar', protocol: 'unknown', connectionType: 'lan' } })).expect(400);
    assert.equal(r.body.error.code, 'VALIDATION_ERROR');
    await request(server).post('/api/screens').set(bearer(u.admin)).send(body({ code: 'HW-Y', integrationMode: 'hardware', gateway: String(simGateway._id), controller: { brand: 'novastar', connectionType: 'lan' } })).expect(400);
  });

  it('admin can set maintenance; operators cannot edit screens', async () => {
    const created = await Screen.findOne({ code: 'LIB-01' });
    const r = await request(server).put(`/api/screens/${created._id}`).set(bearer(u.admin)).send({ displayStatus: 'maintenance', dimensions: { widthPx: 1080, heightPx: 1920 } }).expect(200);
    assert.equal(r.body.data.displayStatus, 'maintenance');
    assert.equal(r.body.data.dimensions.pixelPitchMm, 2.5); // merged
    await request(server).put(`/api/screens/${created._id}`).set(bearer(u.operator)).send({ displayStatus: 'active' }).expect(403);
  });

  it('reference data for the registration form is available to signed-in users', async () => {
    const d = await request(server).get('/api/departments').set(bearer(u.operator)).expect(200);
    assert.ok(d.body.data.some((x) => x.code === 'CSE'));
    await request(server).get('/api/campuses').set(bearer(u.viewer)).expect(200);
    await request(server).get('/api/departments').expect(401);
  });

  it('lists screens with filters for type and status', async () => {
    const r = await request(server).get('/api/screens?screenType=outdoor_led').set(bearer(u.operator)).expect(200);
    assert.deepEqual(r.body.data.map((x) => x.code), ['SIM-A']);
    await request(server).get('/api/screens?screenType=hologram').set(bearer(u.operator)).expect(400);
  });
});

// ================================================================= media
describe('media upload and validation', () => {
  const upload = (user, buf, type, name = 'file.bin', purpose = '') =>
    request(server).post(`/api/media${purpose ? `?purpose=${purpose}` : ''}`).set(bearer(user)).set('Content-Type', type).set('X-File-Name', encodeURIComponent(name)).send(buf);

  it('staff uploads an image and a video; files are identified by content', async () => {
    const img = await upload(u.staff, PNG, 'image/png', 'poster.png').expect(201);
    assert.equal(img.body.data.kind, 'image');
    assert.equal(img.body.data.mimeType, 'image/png');
    assert.match(img.body.data.url, /\/api\/media\/[a-f0-9]{24}\/file\?exp=\d+&sig=/);
    const vid = await upload(u.staff, MP4, 'application/octet-stream', 'clip.mp4').expect(201);
    assert.equal(vid.body.data.kind, 'video');
    assert.equal(vid.body.data.mimeType, 'video/mp4');
  });

  it('rejects executables (even renamed), mismatched types, empty bodies', async () => {
    const r = await upload(u.staff, EXE, 'image/png', 'innocent.png').expect(415);
    assert.equal(r.body.error.code, 'UNSUPPORTED_MEDIA');
    await upload(u.staff, Buffer.from('<svg onload="alert(1)"></svg>'), 'image/svg+xml', 'x.svg').expect(415);
    await upload(u.staff, PNG, 'image/jpeg', 'lie.jpg').expect(400);
    await request(server).post('/api/media').set(bearer(u.staff)).set('Content-Type', 'image/png').expect(400);
  });

  it('viewer and operator cannot upload; only admins can upload the logo', async () => {
    await upload(u.viewer, PNG, 'image/png').expect(403);
    await upload(u.operator, PNG, 'image/png').expect(403);
    await upload(u.staff, PNG, 'image/png', 'logo.png', 'logo').expect(403);
    await upload(u.admin, PNG, 'image/png', 'logo.png', 'logo').expect(201);
  });

  it('files are served only through valid signed URLs', async () => {
    const img = await upload(u.staff, PNG, 'image/png').expect(201);
    const file = await request(server).get(img.body.data.url).expect(200);
    assert.equal(file.headers['content-type'], 'image/png');
    assert.equal(file.headers['x-content-type-options'], 'nosniff');
    const id = img.body.data._id;
    await request(server).get(`/api/media/${id}/file`).expect(404);
    await request(server).get(img.body.data.url.replace(/sig=[^&]+/, 'sig=forged')).expect(404);
    await request(server).get(img.body.data.url.replace(/exp=\d+/, 'exp=1')).expect(404);
  });

  it('image announcements need your own uploaded image', async () => {
    const vid = await upload(u.staff, MP4, 'video/mp4').expect(201);
    const bad = await request(server).post('/api/announcements').set(bearer(u.staff)).send({ title: 'Poster day', category: 'college_events', contentType: 'image', content: { media: vid.body.data._id } }).expect(400);
    assert.ok(bad.body.error.details.some((d) => d.field === 'content.media'));
    const img = await upload(u.staff, PNG, 'image/png').expect(201);
    const okRes = await request(server).post('/api/announcements').set(bearer(u.staff)).send({ title: 'Poster day', category: 'college_events', contentType: 'image', content: { media: img.body.data._id, text: 'Caption' } }).expect(201);
    assert.match(okRes.body.data.content.mediaUrl, /sig=/);
  });
});

// ================================================================= publishing to simulated screens
describe('publishing to multiple simulated LED screens', () => {
  it('display confirmed (simulated) when a display page is open; content arrives live', async () => {
    const page = openDisplay('sim-a');
    await once(page, 'display:sync');
    const ann = await approved({ contentType: 'scrolling_text', content: { text: 'Exams begin Monday' } });

    const res = await publish(u.operator, ann._id, [s.simA._id]).expect(200);
    const d = res.body.data.deliveries[0];
    assert.equal(d.state, 'display_confirmed');
    assert.equal(d.isSimulated, true);
    assert.equal(d.stateLabel, 'Display confirmed (simulated)');
    assert.deepEqual(d.history.map((h) => h.state), ['queued', 'gateway_received', 'accepted_by_controller', 'display_confirmed']);
    assert.match(d.history.at(-1).detail, /not a physical LED/);
    assert.equal(page.received.at(-1).text, 'Exams begin Monday');
    assert.equal(page.received.at(-1).contentType, 'scrolling_text');
    assert.equal(res.body.data.announcement.status, 'published');
    assert.ok(await DisplayContent.exists({ announcement: ann._id, screen: s.simA._id, status: 'active' }));
    assert.ok(await AuditLog.exists({ action: 'announcement.publish', entityId: ann._id }));
  });

  it('publishes to several screens at once with an independent state per screen', async () => {
    const pageA = openDisplay('sim-a');
    await once(pageA, 'display:sync');
    const ann = await approved();
    const res = await publish(u.operator, ann._id, [s.simA._id, s.simB._id]).expect(200);
    const byScreen = Object.fromEntries(res.body.data.deliveries.map((x) => [x.screen.code, x.state]));
    assert.equal(byScreen['SIM-A'], 'display_confirmed');
    assert.equal(byScreen['SIM-B'], 'unknown'); // no page open for sim-b
  });

  it('with no display page open the state is UNKNOWN, and the content appears when a page connects', async () => {
    const ann = await approved({ content: { text: 'Shown when the page opens' } });
    const res = await publish(u.operator, ann._id, [s.simB._id]).expect(200);
    assert.equal(res.body.data.deliveries[0].state, 'unknown');
    assert.match(res.body.data.deliveries[0].history.at(-1).detail, /No simulated display page is open/);
    const page = openDisplay('sim-b');
    const sync = await once(page, 'display:sync');
    assert.ok(sync.playlist.some((p) => p.text === 'Shown when the page opens'));
  });

  it('static text and scrolling text keep their own display settings', async () => {
    const page = openDisplay('sim-a');
    await once(page, 'display:sync');
    const ann = await approved({ contentType: 'static_text', content: { text: 'Library closed today' }, displaySettings: { animation: 'none', textAlign: 'left', fontFamily: 'serif' } });
    await publish(u.operator, ann._id, [s.simA._id]).expect(200);
    const item = page.received.at(-1);
    assert.equal(item.contentType, 'static_text');
    assert.equal(item.displaySettings.animation, 'none');
    assert.equal(item.displaySettings.fontFamily, 'serif');
  });

  it('image and video content reach the display with working signed media URLs', async () => {
    const img = await request(server).post('/api/media').set(bearer(u.staff)).set('Content-Type', 'image/png').send(PNG).expect(201);
    const vid = await request(server).post('/api/media').set(bearer(u.staff)).set('Content-Type', 'video/mp4').send(MP4).expect(201);
    const page = openDisplay('sim-a');
    await once(page, 'display:sync');

    const a1 = await approved({ contentType: 'image', content: { text: 'Fest poster', media: img.body.data._id } });
    const a2 = await approved({ contentType: 'video', content: { text: '', media: vid.body.data._id } });
    assert.equal((await publish(u.operator, a1._id, [s.simA._id]).expect(200)).body.data.deliveries[0].state, 'display_confirmed');
    assert.equal((await publish(u.operator, a2._id, [s.simA._id]).expect(200)).body.data.deliveries[0].state, 'display_confirmed');

    const [imgItem, vidItem] = page.received.slice(-2);
    assert.equal(imgItem.media.kind, 'image');
    assert.equal(vidItem.media.kind, 'video');
    const f1 = await request(server).get(imgItem.media.url).expect(200);
    assert.equal(f1.headers['content-type'], 'image/png');
    const f2 = await request(server).get(vidItem.media.url).expect(200);
    assert.equal(f2.headers['content-type'], 'video/mp4');
    // Media on an active display is also public without a signature (display pages)
    await request(server).get(`/api/media/${img.body.data._id}/file`).expect(200);
  });

  it('a display page that cannot render reports failure', async () => {
    await closeDisplays('sim-b');
    const page = openDisplay('sim-b', { ack: { accepted: false, reason: 'Video codec not supported by this browser' } });
    await once(page, 'display:sync');
    const ann = await approved();
    const d = (await publish(u.operator, ann._id, [s.simB._id]).expect(200)).body.data.deliveries[0];
    assert.equal(d.state, 'failed');
    assert.equal(d.errorCode, 'RECEIVER_REJECTED');
    page.disconnect();
  });

  it('emergency content overrides normal content on the display', async () => {
    const ann = await approved({ category: 'emergency', isEmergency: true, priority: 'emergency', content: { text: 'Evacuate Block C now' } });
    await publish(u.operator, ann._id, [s.simA._id]).expect(200);
    const feed = await request(server).get('/api/display/screens/sim-a').expect(200);
    assert.equal(feed.body.data.emergencyOverride, true);
    const playing = feed.body.data.playlist.filter((p) => feed.body.data.nowPlayingIds.includes(p.id));
    assert.ok(playing.length >= 1 && playing.every((p) => p.isEmergency));
    // stop it again so later tests see normal content
    const dc = await DisplayContent.findOne({ announcement: ann._id, status: 'active' });
    await request(server).delete(`/api/display/content/${dc._id}`).set(bearer(u.operator)).expect(200);
  });
});

// ================================================================= authorization & content rules
describe('unauthorized publishing and content rules', () => {
  it('only LED operators and Super Admin can publish', async () => {
    const ann = await approved();
    await request(server).post('/api/display/publish').send({ announcementId: String(ann._id), screenIds: [String(s.simA._id)] }).expect(401);
    for (const who of ['staff', 'principal', 'viewer']) {
      await publish(u[who], ann._id, [s.simA._id]).expect(403);
    }
    await publish(u.admin, ann._id, [s.simA._id]).expect(200);
  });

  it('rejected, pending, draft and expired content cannot be displayed', async () => {
    const rejected = await Announcement.create({ title: 'Rejected one', content: { text: 'x' }, createdBy: u.staff._id, status: 'rejected', rejectionReason: 'No', targetScreens: [s.simA._id] });
    const r1 = await publish(u.operator, rejected._id, [s.simA._id]).expect(409);
    assert.equal(r1.body.error.code, 'REJECTED_NOT_PUBLISHABLE');
    const pending = await Announcement.create({ title: 'Pending one', content: { text: 'x' }, createdBy: u.staff._id, status: 'pending', targetScreens: [s.simA._id] });
    assert.equal((await publish(u.operator, pending._id, [s.simA._id]).expect(409)).body.error.code, 'NOT_APPROVED');
    const expired = await approved({ startAt: new Date(Date.now() - 3 * 3600e3), endAt: new Date(Date.now() - 1000) });
    assert.ok(['EXPIRED', 'NOT_APPROVED'].includes((await publish(u.operator, expired._id, [s.simA._id]).expect(409)).body.error.code));
    assert.ok(await AuditLog.exists({ action: 'announcement.publish', outcome: 'denied' }));
  });

  it('only screens the Principal approved can be selected', async () => {
    const ann = await approved({ targetScreens: [s.simA._id] });
    const r = await publish(u.operator, ann._id, [s.simA._id, s.simB._id]).expect(409);
    assert.equal(r.body.error.code, 'SCREEN_NOT_APPROVED');
  });

  it('screens under maintenance cannot receive content', async () => {
    const ann = await approved();
    const r = await publish(u.operator, ann._id, [s.maint._id]).expect(409);
    assert.equal(r.body.error.code, 'SCREEN_UNAVAILABLE');
  });

  it('the public display feed only contains published content', async () => {
    const draft = await Announcement.create({ title: 'Secret draft', content: { text: 'not for screens' }, createdBy: u.staff._id, targetScreens: [s.simA._id] });
    const feed = await request(server).get('/api/display/screens/sim-a').expect(200);
    assert.ok(!feed.body.data.playlist.some((p) => p.announcementId === String(draft._id)));
    assert.equal(feed.body.data.mode, 'simulation');
    await request(server).get('/api/display/screens/no-such-screen').expect(404);
  });
});

// ================================================================= connections
describe('screen disconnection and reconnection', () => {
  it('opening and closing a display page drives online/offline status and live events', async () => {
    await closeDisplays('sim-b'); // make sure nothing is connected to sim-b
    const monitor = userSocket(u.operator);
    await once(monitor, 'session:ready');

    const online = once(monitor, 'screen:online', (e) => e.screenId === String(s.simB._id));
    const page = openDisplay('sim-b');
    await once(page, 'display:sync');
    await online;
    let st = await request(server).get(`/api/screens/${s.simB._id}/status`).set(bearer(u.operator)).expect(200);
    assert.equal(st.body.data.connectionStatus, 'online');
    assert.equal(st.body.data.liveReceivers, 1);

    const offline = once(monitor, 'screen:offline', (e) => e.screenId === String(s.simB._id));
    page.disconnect();
    await offline;
    await wait(100);
    st = await request(server).get(`/api/screens/${s.simB._id}/status`).set(bearer(u.operator)).expect(200);
    assert.equal(st.body.data.connectionStatus, 'offline');

    // Reconnection: comes back online and receives the current playlist again
    const again = openDisplay('sim-b');
    const sync = await once(again, 'display:sync');
    assert.ok(Array.isArray(sync.playlist));
    st = await request(server).get(`/api/screens/${s.simB._id}/status`).set(bearer(u.operator)).expect(200);
    assert.equal(st.body.data.connectionStatus, 'online');
  });

  it('a display key protects a screen\'s page and feed', async () => {
    const res = await request(server).post(`/api/screens/${s.keyed._id}/display-key`).set(bearer(u.admin)).expect(200);
    const key = res.body.data.key;
    await request(server).post(`/api/screens/${s.keyed._id}/display-key`).set(bearer(u.operator)).expect(403);
    const refused = track(connect(`${url}/display`, { auth: { screen: 'sim-key' }, transports: ['websocket'], reconnection: false, forceNew: true }));
    const err = await once(refused, 'connect_error');
    assert.equal(err.data?.code, 'DISPLAY_NOT_FOUND');
    const okPage = openDisplay('sim-key', { key });
    await once(okPage, 'display:sync');
    await request(server).get('/api/display/screens/sim-key').expect(404);
    await request(server).get(`/api/display/screens/sim-key?key=${encodeURIComponent(key)}`).expect(200);
  });
});

// ================================================================= gateways (hardware path, no real hardware)
describe('gateway delivery path', () => {
  let gw;
  let apiKey;
  let hw;

  function openGateway(handlers = {}) {
    const sock = track(connect(`${url}/gateway`, { auth: { gatewayId: String(gw._id), apiKey }, transports: ['websocket'], reconnection: false, forceNew: true }));
    sock.on('gateway:publish', (job, ack) => (handlers.publish ? handlers.publish(job, ack, sock) : ack({ received: true })));
    return sock;
  }

  before(async () => {
    const res = await request(server).post('/api/gateways').set(bearer(u.admin)).send({ name: 'Block A Pi', location: 'Server room' }).expect(201);
    apiKey = res.body.data.apiKey;
    gw = res.body.data.gateway;
    assert.match(apiKey, /^gk_/);
    hw = await Screen.create({
      name: 'Main Gate Physical', code: 'HW-GATE', slug: 'hw-gate', campus: (await Campus.findOne())._id, integrationMode: 'hardware', gateway: gw._id,
      dimensions: { widthPx: 384, heightPx: 96 }, controller: { brand: 'other', model: 'Unknown controller', protocol: 'unknown', connectionType: 'lan' },
    });
    s.hw = hw;
  });

  const hwAnn = () => approved({ targetScreens: [hw._id] });

  it('the API key is shown once and stored only as a hash; wrong keys are refused', async () => {
    const stored = await Gateway.findById(gw._id).select('+apiKeyHash');
    assert.notEqual(stored.apiKeyHash, apiKey);
    assert.equal(stored.apiKeyHash.length, 64);
    const list = await request(server).get('/api/gateways').set(bearer(u.operator)).expect(200);
    assert.ok(!JSON.stringify(list.body).includes(apiKey));
    const bad = track(connect(`${url}/gateway`, { auth: { gatewayId: String(gw._id), apiKey: 'gk_wrong' }, transports: ['websocket'], reconnection: false, forceNew: true }));
    assert.equal((await once(bad, 'connect_error')).data?.code, 'GATEWAY_AUTH_FAILED');
    await request(server).post(`/api/gateways/${gw._id}/heartbeat`).set('X-Gateway-Key', 'gk_wrong').send({}).expect(401);
    await request(server).post(`/api/gateways/${gw._id}/heartbeat`).set('X-Gateway-Key', apiKey).send({ screens: [{ screenId: String(hw._id), reachable: true }] }).expect(200);
    assert.ok((await Screen.findById(hw._id)).lastHeartbeatAt);
  });

  it('gateway disconnected → delivery FAILED (GATEWAY_OFFLINE)', async () => {
    const ann = await hwAnn();
    const d = (await publish(u.operator, ann._id, [hw._id]).expect(200)).body.data.deliveries[0];
    assert.equal(d.state, 'failed');
    assert.equal(d.errorCode, 'GATEWAY_OFFLINE');
    assert.equal(d.isSimulated, false);
  });

  it('gateway received → controller accepted → display confirmed, only as the gateway reports them', async () => {
    const sock = openGateway({
      publish: (job, ack, g) => {
        ack({ received: true });
        setTimeout(() => g.emit('gateway:delivery', { logId: job.logId, state: 'accepted_by_controller', detail: 'controller ACK' }), 150);
        setTimeout(() => g.emit('gateway:delivery', { logId: job.logId, state: 'display_confirmed', detail: 'controller reported shown' }), 300);
      },
    });
    await once(sock, 'connect');
    const ann = await hwAnn();
    const d = (await publish(u.operator, ann._id, [hw._id]).expect(200)).body.data.deliveries[0];
    assert.equal(d.state, 'gateway_received');
    assert.equal(d.stateLabel, 'Gateway received'); // not labelled simulated, not claimed displayed
    const final = await waitForLogState(d._id, 'display_confirmed');
    assert.deepEqual(final.stateHistory.map((h) => h.state), ['queued', 'gateway_received', 'accepted_by_controller', 'display_confirmed']);
    sock.disconnect();
    await wait(150);
  });

  it('a gateway without an adapter for the controller → FAILED (NO_ADAPTER); retry creates a new attempt', async () => {
    const sock = openGateway({ publish: (_job, ack) => ack({ received: false, code: 'NO_ADAPTER', message: 'No adapter for brand "other"' }) });
    await once(sock, 'connect');
    const ann = await hwAnn();
    const d = (await publish(u.operator, ann._id, [hw._id]).expect(200)).body.data.deliveries[0];
    assert.equal(d.state, 'failed');
    assert.equal(d.errorCode, 'NO_ADAPTER');
    const retry = await request(server).post(`/api/display/deliveries/${d._id}/retry`).set(bearer(u.operator)).expect(200);
    assert.equal(retry.body.data.retryCount, 1);
    assert.equal(retry.body.data.state, 'failed');
    await request(server).post(`/api/display/deliveries/${d._id}/retry`).set(bearer(u.staff)).expect(403);
    sock.disconnect();
    await wait(150);
  });

  it('gateway disconnects before confirming → state becomes UNKNOWN (never assumed shown)', async () => {
    const sock = openGateway({ publish: (_job, ack) => ack({ received: true }) });
    await once(sock, 'connect');
    const ann = await hwAnn();
    const d = (await publish(u.operator, ann._id, [hw._id]).expect(200)).body.data.deliveries[0];
    assert.equal(d.state, 'gateway_received');
    sock.disconnect();
    const after = await waitForLogState(d._id, 'unknown');
    assert.equal(after.state, 'unknown');
    assert.match(after.stateHistory.at(-1).detail, /disconnected before confirming/);
    const st = await request(server).get(`/api/screens/${hw._id}/status`).set(bearer(u.operator)).expect(200);
    assert.equal(st.body.data.connectionStatus, 'offline');
  });

  it('a gateway cannot report on deliveries that were not sent through it, nor move states backwards', async () => {
    const sock = openGateway();
    await once(sock, 'connect');
    const simLog = await PublishingLog.findOne({ isSimulated: true });
    const res = await new Promise((r) => sock.emit('gateway:delivery', { logId: String(simLog._id), state: 'display_confirmed' }, r));
    assert.equal(res.ok, false);
    const confirmed = await PublishingLog.findOne({ gateway: gw._id, state: 'display_confirmed' });
    const back = await new Promise((r) => sock.emit('gateway:delivery', { logId: String(confirmed._id), state: 'gateway_received' }, r));
    assert.equal(back.state, 'display_confirmed');
    sock.disconnect();
  });
});

// ================================================================= scheduling, history, monitoring
describe('scheduling, history and monitoring', () => {
  it('content scheduled for later starts automatically', async () => {
    const page = openDisplay('sim-a');
    await once(page, 'display:sync');
    const ann = await approved({ startAt: new Date(Date.now() + 3600e3), endAt: new Date(Date.now() + 7200e3), content: { text: 'Starts later' } });
    const res = await publish(u.operator, ann._id, [s.simA._id]).expect(200);
    assert.equal(res.body.data.announcement.status, 'scheduled');
    let feed = (await request(server).get('/api/display/screens/sim-a').expect(200)).body.data;
    const item = feed.playlist.find((p) => p.announcementId === String(ann._id));
    assert.ok(item && !feed.nowPlayingIds.includes(item.id));

    // Time passes: move the window to now and run the scheduler tick.
    await Announcement.updateOne({ _id: ann._id }, { $set: { startAt: new Date(Date.now() - 1000) } });
    await DisplayContent.updateOne({ announcement: ann._id, status: 'active' }, { $set: { startAt: new Date(Date.now() - 1000) } });
    const synced = once(page, 'display:sync', (f) => f.nowPlayingIds.length > 0);
    const r = await runDisplaySchedule();
    assert.ok(r.activated >= 1);
    assert.equal((await Announcement.findById(ann._id)).status, 'published');
    feed = await synced;
    assert.ok(feed.playlist.some((p) => p.announcementId === String(ann._id) && feed.nowPlayingIds.includes(p.id)));
  });

  it('ended content expires and leaves the display', async () => {
    const ann = await approved({ content: { text: 'Ends now' } });
    await publish(u.operator, ann._id, [s.simA._id]).expect(200);
    await DisplayContent.updateOne({ announcement: ann._id, status: 'active' }, { $set: { endAt: new Date(Date.now() - 1000) } });
    const r = await runDisplaySchedule();
    assert.ok(r.expiredContent >= 1);
    const feed = (await request(server).get('/api/display/screens/sim-a').expect(200)).body.data;
    assert.ok(!feed.playlist.some((p) => p.announcementId === String(ann._id)));
  });

  it('display history lists deliveries with filters; staff cannot see it', async () => {
    const all = await request(server).get('/api/display/deliveries?limit=50').set(bearer(u.operator)).expect(200);
    assert.ok(all.body.meta.total >= 5);
    const failed = await request(server).get('/api/display/deliveries?state=failed').set(bearer(u.principal)).expect(200);
    assert.ok(failed.body.data.every((d) => d.state === 'failed'));
    const sim = await request(server).get('/api/display/deliveries?simulated=true&limit=50').set(bearer(u.operator)).expect(200);
    assert.ok(sim.body.data.every((d) => d.isSimulated && /\(simulated\)/.test(d.stateLabel)));
    const perScreen = await request(server).get(`/api/screens/${s.simA._id}/history`).set(bearer(u.operator)).expect(200);
    assert.ok(perScreen.body.data.every((d) => d.screen.code === 'SIM-A'));
    await request(server).get('/api/display/deliveries').set(bearer(u.staff)).expect(403);
  });

  it('monitoring summary shows screens, gateways and recent problems', async () => {
    const res = await request(server).get('/api/screens/monitoring/summary').set(bearer(u.operator)).expect(200);
    const d = res.body.data;
    assert.ok(d.counts.total >= 5);
    assert.ok(d.gateways.some((g) => g.isSimulated && g.status === 'online'));
    assert.ok(d.gateways.some((g) => !g.isSimulated));
    assert.ok(d.recentProblems.length >= 1);
    assert.ok(d.screens.find((x) => x.code === 'SIM-A').currentContent);
    await request(server).get('/api/screens/monitoring/summary').set(bearer(u.staff)).expect(403);
  });

  it('branding: admins set the college name; display pages see it', async () => {
    await request(server).put('/api/display/branding').set(bearer(u.operator)).send({ collegeName: 'Hack' }).expect(403);
    await request(server).put('/api/display/branding').set(bearer(u.admin)).send({ collegeName: 'Govt. Engineering College' }).expect(200);
    const feed = (await request(server).get('/api/display/screens/sim-a').expect(200)).body.data;
    assert.equal(feed.branding.collegeName, 'Govt. Engineering College');
  });
});
```

### `backend/tests/announcements.test.js`

**Purpose:** UPDATED. Image content now needs an uploaded file; unknown content type rejected.

```javascript
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { Announcement, ApprovalLog, AuditLog, Campus, Department, Notification, Screen } from '../src/models/index.js';
import { expireDueAnnouncements } from '../src/services/announcementService.js';
import { toZonedInputValue } from '../src/utils/datetime.js';
import { bearer, createUser, startDb, stopDb } from './helpers/testUtils.js';

let app;
const u = {};
const s = {};
const TZ = 'Asia/Kolkata';
const inHours = (h) => toZonedInputValue(new Date(Date.now() + h * 3600e3), TZ);
// Phase 4: approved/scheduled/published announcements must carry a recorded approval.
const approval = () => ({ approvedBy: u.principal._id, approvedAt: new Date(Date.now() - 3 * 864e5) });

before(async () => {
  await startDb();
  app = createApp();
  const campus = await Campus.create({ name: 'Main', code: 'MAIN' });
  const cse = await Department.create({ name: 'CSE', code: 'CSE', campus: campus._id });
  const ece = await Department.create({ name: 'ECE', code: 'ECE', campus: campus._id });
  const screen = (code, departments) =>
    Screen.create({ name: `${code} LED`, code, campus: campus._id, departments, isDemo: true, dimensions: { widthPx: 256, heightPx: 64 } });
  s.cse = await screen('CSE-1', [cse._id]);
  s.ece = await screen('ECE-1', [ece._id]);
  s.shared = await screen('AUDI', [cse._id, ece._id]);

  u.admin = await createUser({ role: 'super_admin', email: 'admin@t.local' });
  u.principal = await createUser({ role: 'principal', email: 'principal@t.local' });
  u.staff = await createUser({ role: 'staff', email: 'staff@t.local', department: cse._id, campus: campus._id });
  u.staff2 = await createUser({ role: 'staff', email: 'staff2@t.local', department: cse._id });
  u.staffEce = await createUser({ role: 'staff', email: 'ece@t.local', department: ece._id });
  u.operator = await createUser({ role: 'led_operator', email: 'operator@t.local' });
  u.viewer = await createUser({ role: 'viewer', email: 'viewer@t.local' });
});
after(stopDb);

let seq = 0;
const valid = (over = {}) => {
  seq += 1;
  return {
    title: `Mid-semester exams ${seq}`,
    content: { text: `Exams begin Monday at 9:30 AM in Block A (${seq})` },
    category: 'examination',
    priority: 'high',
    contentType: 'scrolling_text',
    targetScreens: [String(s.cse._id)],
    startAt: inHours(1),
    endAt: inHours(48),
    displaySettings: { textColor: '#FFD400', backgroundColor: '#000000', fontSizePx: 40, durationSeconds: 20, scrollSpeed: 6 },
    ...over,
  };
};
const create = (user, body) => request(app).post('/api/announcements').set(bearer(user)).send(body);

describe('create announcement', () => {
  it('staff creates a draft (201) with timezone-correct dates and audit entry', async () => {
    const body = valid({ startAt: '2030-01-15T09:00', endAt: '2030-01-16T18:00' });
    const res = await create(u.staff, body).expect(201);
    const a = res.body.data;
    assert.equal(a.status, 'draft');
    assert.equal(a.createdBy.email, 'staff@t.local');
    assert.equal(a.startAt, '2030-01-15T03:30:00.000Z'); // 09:00 IST
    assert.equal(a.timezone, 'Asia/Kolkata');
    assert.equal(a.displaySettings.animation, 'scroll_left');
    assert.equal(a.targetScreens[0].code, 'CSE-1');
    assert.deepEqual(
      { canEdit: a.actions.canEdit, canDelete: a.actions.canDelete, canSubmit: a.actions.canSubmit },
      { canEdit: true, canDelete: true, canSubmit: true },
    );
    assert.ok(!('contentHash' in a));
    assert.equal(await AuditLog.countDocuments({ action: 'announcement.create', entityId: a._id }), 1);
  });

  it('saves an incomplete draft (no screens or dates yet)', async () => {
    const res = await create(u.staff, { title: 'Holiday notice', content: { text: 'College closed Friday' }, category: 'holidays' }).expect(201);
    assert.equal(res.body.data.startAt, null);
    assert.deepEqual(res.body.data.targetScreens, []);
  });

  it('static text gets no scrolling animation', async () => {
    const res = await create(u.staff, valid({ contentType: 'static_text', displaySettings: { animation: 'scroll_left' } })).expect(201);
    assert.equal(res.body.data.displaySettings.animation, 'none');
  });

  it('strips HTML from title and message', async () => {
    const res = await create(u.staff, valid({ title: '<b>Placement</b> drive <script>x</script>', content: { text: '<i>Infosys</i> on campus' } })).expect(201);
    assert.equal(res.body.data.title, 'Placement drive x');
    assert.equal(res.body.data.content.text, 'Infosys on campus');
  });

  it('viewer and LED operator cannot create', async () => {
    await create(u.viewer, valid()).expect(403);
    await create(u.operator, valid()).expect(403);
  });

  it('staff cannot create emergency alerts; principal can (priority forced to emergency)', async () => {
    const r1 = await create(u.staff, valid({ category: 'emergency' })).expect(403);
    assert.equal(r1.body.error.code, 'EMERGENCY_NOT_ALLOWED');
    const r2 = await create(u.principal, valid({ category: 'emergency', priority: 'low' })).expect(201);
    assert.equal(r2.body.data.priority, 'emergency');
    assert.equal(r2.body.data.isEmergency, true);
    const r3 = await create(u.principal, valid({ category: 'general' })).expect(403);
    assert.equal(r3.body.error.code, 'FORBIDDEN');
  });

  it('staff can only target screens assigned to their department', async () => {
    const r = await create(u.staff, valid({ targetScreens: [String(s.ece._id)] })).expect(403);
    assert.equal(r.body.error.code, 'SCREEN_NOT_ASSIGNABLE');
    await create(u.staff, valid({ targetScreens: [String(s.shared._id)] })).expect(201);
    await create(u.admin, valid({ targetScreens: [String(s.ece._id)] })).expect(201);
  });

  it('rejects a duplicate announcement from the same author', async () => {
    const body = valid();
    await create(u.staff, body).expect(201);
    const dup = await create(u.staff, { ...body, title: body.title.toUpperCase() }).expect(409);
    assert.equal(dup.body.error.code, 'DUPLICATE_ANNOUNCEMENT');
  });
});

describe('invalid announcement data', () => {
  const cases = [
    ['missing title', (b) => delete b.title, 'title'],
    ['short title', (b) => (b.title = 'Hi'), 'title'],
    ['empty message', (b) => (b.content = { text: '   ' }), 'content.text'],
    ['bad category', (b) => (b.category = 'party'), 'category'],
    ['bad colour', (b) => (b.displaySettings.textColor = 'yellow'), 'displaySettings.textColor'],
    ['font too large', (b) => (b.displaySettings.fontSizePx = 900), 'displaySettings.fontSizePx'],
    ['duration too short', (b) => (b.displaySettings.durationSeconds = 1), 'displaySettings.durationSeconds'],
    ['image content without an uploaded file', (b) => (b.contentType = 'image'), 'content.media'],
    ['unknown content type', (b) => (b.contentType = 'hologram'), 'contentType'],
    ['bad date format', (b) => (b.startAt = '10/12/2026'), 'startAt'],
    ['impossible date', (b) => (b.startAt = '2030-02-31T10:00'), 'startAt'],
    ['end before start', (b) => (b.endAt = b.startAt) , 'endAt'],
    ['unknown screen id', (b) => (b.targetScreens = ['000000000000000000000000']), 'targetScreens'],
    ['malformed screen id', (b) => (b.targetScreens = ['abc']), 'targetScreens.0'],
    ['status injection', (b) => (b.status = 'approved'), null],
    ['createdBy injection', (b) => (b.createdBy = String(u.admin._id)), null],
  ];
  for (const [name, mutate, field] of cases) {
    it(`400 for ${name}`, async () => {
      const body = valid();
      mutate(body);
      const res = await create(u.staff, body).expect(400);
      assert.ok(['VALIDATION_ERROR'].includes(res.body.error.code), res.body.error.code);
      if (field) assert.ok(res.body.error.details.some((d) => d.field === field), JSON.stringify(res.body.error.details));
    });
  }

  it('strips $operators from bodies instead of passing them to MongoDB', async () => {
    const res = await create(u.staff, { ...valid(), title: { $gt: '' } }).expect(400);
    assert.equal(res.body.error.code, 'VALIDATION_ERROR');
  });
});

describe('update and delete drafts', () => {
  let draft;
  before(async () => {
    draft = (await create(u.staff, valid())).body.data;
  });

  it('owner updates own draft; revision and editor recorded', async () => {
    const res = await request(app)
      .put(`/api/announcements/${draft._id}`)
      .set(bearer(u.staff))
      .send({ title: 'Updated exam notice', displaySettings: { fontSizePx: 32 } })
      .expect(200);
    assert.equal(res.body.data.title, 'Updated exam notice');
    assert.equal(res.body.data.displaySettings.fontSizePx, 32);
    assert.equal(res.body.data.displaySettings.textColor, '#FFD400'); // merged, not replaced
    assert.equal(res.body.data.revision, 2);
    assert.equal(res.body.data.lastEditedBy.email, 'staff@t.local');
  });

  it('unauthorized update: another staff member cannot see it (404)', async () => {
    await request(app).put(`/api/announcements/${draft._id}`).set(bearer(u.staff2)).send({ title: 'Hijacked title' }).expect(404);
  });

  it('unauthorized update: principal can see it but is not the owner (403 NOT_OWNER)', async () => {
    const r = await request(app).put(`/api/announcements/${draft._id}`).set(bearer(u.principal)).send({ title: 'Principal edit' }).expect(403);
    assert.equal(r.body.error.code, 'NOT_OWNER');
  });

  it('unauthorized update: viewer and operator are blocked by role (403)', async () => {
    await request(app).put(`/api/announcements/${draft._id}`).set(bearer(u.viewer)).send({ title: 'Viewer edit' }).expect(403);
    await request(app).put(`/api/announcements/${draft._id}`).set(bearer(u.operator)).send({ title: 'Operator edit' }).expect(403);
  });

  it('cannot change status or ownership through update', async () => {
    await request(app).put(`/api/announcements/${draft._id}`).set(bearer(u.staff)).send({ status: 'approved' }).expect(400);
    await request(app).put(`/api/announcements/${draft._id}`).set(bearer(u.staff)).send({ createdBy: String(u.staff2._id) }).expect(400);
  });

  it('super admin may edit any draft', async () => {
    await request(app).put(`/api/announcements/${draft._id}`).set(bearer(u.admin)).send({ priority: 'normal' }).expect(200);
  });

  it('unauthorized delete: other staff 404, principal 403, viewer 403', async () => {
    await request(app).delete(`/api/announcements/${draft._id}`).set(bearer(u.staff2)).expect(404);
    await request(app).delete(`/api/announcements/${draft._id}`).set(bearer(u.principal)).expect(403);
    await request(app).delete(`/api/announcements/${draft._id}`).set(bearer(u.viewer)).expect(403);
  });

  it('owner deletes own draft (soft delete)', async () => {
    const d = (await create(u.staff, valid())).body.data;
    await request(app).delete(`/api/announcements/${d._id}`).set(bearer(u.staff)).expect(200);
    await request(app).get(`/api/announcements/${d._id}`).set(bearer(u.staff)).expect(404);
    const raw = await Announcement.findById(d._id).setOptions({ withDeleted: true });
    assert.equal(raw.isDeleted, true);
    assert.equal(String(raw.deletedBy), String(u.staff._id));
  });

  it('returns 400 for malformed ids', async () => {
    await request(app).put('/api/announcements/not-an-id').set(bearer(u.staff)).send({ title: 'Whatever title' }).expect(400);
  });
});

describe('submit for approval', () => {
  it('rejects incomplete drafts with field details', async () => {
    const d = (await create(u.staff, { title: 'Incomplete one', content: { text: 'No screens yet' }, category: 'general' })).body.data;
    const res = await request(app).post(`/api/announcements/${d._id}/submit`).set(bearer(u.staff)).expect(400);
    assert.equal(res.body.error.code, 'SUBMISSION_INCOMPLETE');
    const fields = res.body.error.details.map((x) => x.field);
    for (const f of ['targetScreens', 'startAt', 'endAt']) assert.ok(fields.includes(f), f);
  });

  it('submits a complete draft → PENDING, logs it and notifies approvers', async () => {
    const d = (await create(u.staff, valid())).body.data;
    const res = await request(app).post(`/api/announcements/${d._id}/submit`).set(bearer(u.staff)).expect(200);
    assert.equal(res.body.data.status, 'pending');
    assert.ok(res.body.data.submittedAt);
    assert.equal(res.body.data.actions.canEdit, false);

    const log = await ApprovalLog.findOne({ announcement: d._id });
    assert.equal(log.action, 'submitted');
    assert.equal(log.toStatus, 'pending');
    const notified = await Notification.find({ entityId: d._id }).select('recipient');
    const ids = notified.map((n) => String(n.recipient));
    assert.ok(ids.includes(String(u.principal._id)));
    // Phase 4: a Super Admin is notified only when explicitly authorised to approve.
    assert.ok(!ids.includes(String(u.admin._id)));
    assert.ok(!ids.includes(String(u.staff._id)));

    // Pending cannot be edited, deleted or resubmitted
    const e = await request(app).put(`/api/announcements/${d._id}`).set(bearer(u.staff)).send({ title: 'Too late edit' }).expect(409);
    assert.equal(e.body.error.code, 'NOT_EDITABLE');
    await request(app).delete(`/api/announcements/${d._id}`).set(bearer(u.staff)).expect(409);
    await request(app).post(`/api/announcements/${d._id}/submit`).set(bearer(u.staff)).expect(409);

    // Principal sees it as approvable (approval endpoint arrives in Phase 4)
    const p = await request(app).get(`/api/announcements/${d._id}`).set(bearer(u.principal)).expect(200);
    assert.equal(p.body.data.actions.canApprove, true);
  });

  it('other users cannot submit someone else\'s draft', async () => {
    const d = (await create(u.staff, valid())).body.data;
    await request(app).post(`/api/announcements/${d._id}/submit`).set(bearer(u.staff2)).expect(404);
    await request(app).post(`/api/announcements/${d._id}/submit`).set(bearer(u.viewer)).expect(403);
  });

  it('refuses to submit a draft whose end time has passed', async () => {
    const d = await Announcement.create({
      title: 'Old draft', content: { text: 'Old' }, createdBy: u.staff._id, targetScreens: [s.cse._id],
      startAt: new Date(Date.now() - 48 * 3600e3), endAt: new Date(Date.now() - 3600e3),
    });
    const res = await request(app).post(`/api/announcements/${d._id}/submit`).set(bearer(u.staff)).expect(400);
    assert.ok(res.body.error.details.some((x) => x.field === 'endAt'));
  });

  it('a rejected announcement can be edited (back to draft) and resubmitted', async () => {
    const d = await Announcement.create({
      ...valid(), startAt: new Date(Date.now() + 3600e3), endAt: new Date(Date.now() + 7200e3), targetScreens: [s.cse._id],
      createdBy: u.staff._id, status: 'rejected', rejectionReason: 'Fix the venue',
    });
    const edited = await request(app).put(`/api/announcements/${d._id}`).set(bearer(u.staff)).send({ content: { text: 'Venue: Block B' } }).expect(200);
    assert.equal(edited.body.data.status, 'draft');
    const sub = await request(app).post(`/api/announcements/${d._id}/submit`).set(bearer(u.staff)).expect(200);
    assert.equal(sub.body.data.status, 'pending');
    assert.equal(sub.body.data.rejectionReason, '');
  });
});

describe('listing: visibility, search, filters, sort and pagination', () => {
  before(async () => {
    // Fixed data for deterministic assertions, owned by staffEce.
    const base = { createdBy: u.staffEce._id, content: { text: 'body' }, targetScreens: [s.ece._id] };
    await Announcement.create([
      { ...base, title: 'ECE Placement drive TCS', category: 'placements', status: 'published', ...approval(), publishedAt: new Date(), endAt: new Date(Date.now() + 864e5) },
      { ...base, title: 'ECE Holiday Diwali', category: 'holidays', status: 'approved', ...approval(), endAt: new Date(Date.now() + 864e5) },
      { ...base, title: 'ECE Lab draft', category: 'department_notices', status: 'draft' },
    ]);
  });

  const list = (user, qs = '') => request(app).get(`/api/announcements${qs}`).set(bearer(user)).expect(200);

  it('staff sees own announcements plus published ones only', async () => {
    const res = await list(u.staff, '?limit=50');
    for (const a of res.body.data) {
      assert.ok(a.createdBy.email === 'staff@t.local' || a.status === 'published', `${a.title} (${a.status})`);
    }
    assert.ok(res.body.data.some((a) => a.title === 'ECE Placement drive TCS'));
    assert.ok(!res.body.data.some((a) => a.title === 'ECE Lab draft'));
  });

  it('viewer sees published only; operator sees approved and published; principal sees all', async () => {
    const v = await list(u.viewer, '?limit=50');
    assert.ok(v.body.data.every((a) => a.status === 'published'));
    const o = await list(u.operator, '?limit=50');
    assert.ok(o.body.data.every((a) => ['approved', 'scheduled', 'published'].includes(a.status)));
    assert.ok(o.body.data.some((a) => a.title === 'ECE Holiday Diwali'));
    const p = await list(u.principal, '?search=ECE%20Lab');
    assert.equal(p.body.data[0].title, 'ECE Lab draft');
  });

  it('searches title and message (case-insensitive, regex-safe)', async () => {
    const res = await list(u.principal, '?search=placement%20DRIVE&limit=50');
    assert.ok(res.body.data.some((a) => a.title === 'ECE Placement drive TCS'));
    assert.ok(res.body.data.every((a) => /placement drive/i.test(`${a.title} ${a.content.text}`)));
    await list(u.principal, '?search=(%5B'); // "([" must not crash the regex
  });

  it('filters by category and by one or more statuses', async () => {
    const c = await list(u.principal, '?category=holidays&limit=50');
    assert.ok(c.body.data.length >= 1 && c.body.data.every((a) => a.category === 'holidays'));
    const st = await list(u.principal, '?status=approved,published&limit=50');
    assert.ok(st.body.data.every((a) => ['approved', 'published'].includes(a.status)));
    await request(app).get('/api/announcements?status=bogus').set(bearer(u.principal)).expect(400);
    await request(app).get('/api/announcements?sort=random').set(bearer(u.principal)).expect(400);
  });

  it('sorts by date (newest / oldest)', async () => {
    const newest = (await list(u.principal, '?sort=newest&limit=50')).body.data.map((a) => a.createdAt);
    const oldest = (await list(u.principal, '?sort=oldest&limit=50')).body.data.map((a) => a.createdAt);
    assert.deepEqual([...newest].sort().reverse(), newest);
    assert.deepEqual([...oldest].sort(), oldest);
  });

  it('paginates with consistent meta and no overlap', async () => {
    const p1 = await list(u.principal, '?limit=2&page=1&sort=oldest');
    const p2 = await list(u.principal, '?limit=2&page=2&sort=oldest');
    assert.equal(p1.body.meta.limit, 2);
    assert.equal(p1.body.meta.totalPages, Math.ceil(p1.body.meta.total / 2));
    assert.equal(p1.body.data.length, 2);
    const ids1 = p1.body.data.map((a) => a._id);
    assert.ok(p2.body.data.every((a) => !ids1.includes(a._id)));
    await request(app).get('/api/announcements?limit=500').set(bearer(u.principal)).expect(400);
  });

  it('?mine=true returns only the caller\'s announcements', async () => {
    const res = await list(u.staffEce, '?mine=true&limit=50');
    assert.ok(res.body.data.length >= 3);
    assert.ok(res.body.data.every((a) => a.createdBy.email === 'ece@t.local'));
  });

  it('stats count per status within visibility', async () => {
    const res = await request(app).get('/api/announcements/stats').set(bearer(u.viewer)).expect(200);
    assert.equal(res.body.data.byStatus.draft, 0);
    assert.ok(res.body.data.byStatus.published >= 1);
  });
});

describe('expired announcements', () => {
  it('published/approved/pending items past their end time become EXPIRED; drafts do not', async () => {
    const past = new Date(Date.now() - 60_000);
    const base = { createdBy: u.staff._id, content: { text: 'x' }, targetScreens: [s.cse._id], startAt: new Date(Date.now() - 864e5), endAt: past };
    const [pub, appr, pend, draft] = await Announcement.create([
      { ...base, title: 'Expired published', status: 'published', ...approval(), publishedAt: new Date(Date.now() - 864e5) },
      { ...base, title: 'Expired approved', status: 'approved', ...approval() },
      { ...base, title: 'Expired pending', status: 'pending' },
      { ...base, title: 'Old draft stays', status: 'draft' },
    ]);

    const n = await expireDueAnnouncements();
    assert.ok(n >= 3);
    for (const doc of [pub, appr, pend]) {
      const fresh = await Announcement.findById(doc._id);
      assert.equal(fresh.status, 'expired', doc.title);
      assert.ok(fresh.expiredAt);
    }
    assert.equal((await Announcement.findById(draft._id)).status, 'draft');
    assert.ok(await AuditLog.exists({ action: 'announcement.expire', entityId: pub._id }));
  });

  it('expires on read (GET) without waiting for the background job', async () => {
    const a = await Announcement.create({
      title: 'About to expire', content: { text: 'x' }, createdBy: u.staff._id, status: 'published', ...approval(),
      publishedAt: new Date(Date.now() - 7200e3), endAt: new Date(Date.now() - 1000),
    });
    const res = await request(app).get(`/api/announcements/${a._id}`).set(bearer(u.staff)).expect(200);
    assert.equal(res.body.data.status, 'expired');
  });

  it('expired and not-yet-started content is excluded from the simulator feed', async () => {
    await Announcement.create([
      { title: 'Live now', content: { text: 'live' }, createdBy: u.staff._id, status: 'published', ...approval(), publishedAt: new Date(), targetScreens: [s.shared._id], startAt: new Date(Date.now() - 3600e3), endAt: new Date(Date.now() + 3600e3) },
      { title: 'Starts tomorrow', content: { text: 'later' }, createdBy: u.staff._id, status: 'published', ...approval(), publishedAt: new Date(), targetScreens: [s.shared._id], startAt: new Date(Date.now() + 864e5), endAt: new Date(Date.now() + 2 * 864e5) },
    ]);
    const res = await request(app).get(`/api/simulator/screens/${s.shared._id}/content`).expect(200);
    assert.deepEqual(res.body.data.playlist.map((p) => p.title), ['Live now']);
  });
});

describe('history', () => {
  it('returns the workflow and edit timeline for one announcement', async () => {
    const d = (await create(u.staff, valid())).body.data;
    await request(app).put(`/api/announcements/${d._id}`).set(bearer(u.staff)).send({ priority: 'normal' }).expect(200);
    await request(app).post(`/api/announcements/${d._id}/submit`).set(bearer(u.staff)).expect(200);
    const res = await request(app).get(`/api/announcements/${d._id}/history`).set(bearer(u.staff)).expect(200);
    const actions = res.body.data.map((e) => e.action);
    for (const a of ['announcement.create', 'announcement.update', 'announcement.submit', 'submitted']) assert.ok(actions.includes(a), a);
    await request(app).get(`/api/announcements/${d._id}/history`).set(bearer(u.staff2)).expect(404);
  });

  it('activity feed only shows announcements the user can see', async () => {
    const res = await request(app).get('/api/announcements/history?limit=50').set(bearer(u.staff2)).expect(200);
    assert.ok(res.body.data.every((e) => e.announcementTitle !== 'ECE Lab draft'));
    const all = await request(app).get('/api/announcements/history?limit=5').set(bearer(u.principal)).expect(200);
    assert.equal(all.body.meta.limit, 5);
  });
});

describe('assignable screens', () => {
  it('staff only gets screens for their department; principal gets all', async () => {
    const st = await request(app).get('/api/screens?assignable=true&limit=50').set(bearer(u.staff)).expect(200);
    assert.deepEqual(st.body.data.map((x) => x.code).sort(), ['AUDI', 'CSE-1']);
    const pr = await request(app).get('/api/screens?assignable=true&limit=50').set(bearer(u.principal)).expect(200);
    assert.equal(pr.body.data.length, 3);
  });
});
```

---

## Frontend — display engine and shared

### `frontend/package.json`

**Purpose:** UPDATED. Version 0.5.0.

```json
{
  "name": "smart-campus-led-frontend",
  "version": "0.5.0",
  "private": true,
  "type": "module",
  "scripts": {
    "dev": "vite",
    "build": "vite build",
    "preview": "vite preview"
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

### `frontend/src/display/displayMeta.js`

**Purpose:** NEW. Fonts, templates, transitions, screen/connection types, delivery labels.

```javascript
// Display-engine vocabulary shared by the studio, previews and live display pages.
// Values mirror backend/src/config/constants.js and backend/src/services/displayPolicy.js.

export const FONT_STACKS = {
  led_mono: '"Courier New", ui-monospace, monospace',
  sans: 'Inter, ui-sans-serif, system-ui, "Segoe UI", Roboto, sans-serif',
  serif: 'Georgia, "Times New Roman", serif',
  condensed: '"Arial Narrow", "Roboto Condensed", "Helvetica Neue", Arial, sans-serif',
  rounded: '"Nunito", "Arial Rounded MT Bold", "Segoe UI", sans-serif',
};

export const FONT_OPTIONS = [
  { value: 'led_mono', label: 'LED mono' },
  { value: 'sans', label: 'Sans' },
  { value: 'serif', label: 'Serif' },
  { value: 'condensed', label: 'Condensed' },
  { value: 'rounded', label: 'Rounded' },
];

export const TRANSITION_OPTIONS = [
  { value: 'none', label: 'Cut (none)' },
  { value: 'fade', label: 'Fade' },
  { value: 'slide_left', label: 'Slide left' },
  { value: 'slide_up', label: 'Slide up' },
  { value: 'zoom', label: 'Zoom' },
];

export const ANIMATION_OPTIONS = {
  scrolling_text: [
    { value: 'scroll_left', label: 'Scroll right → left' },
    { value: 'scroll_right', label: 'Scroll left → right' },
  ],
  static_text: [
    { value: 'none', label: 'None' },
    { value: 'fade', label: 'Pulse (fade)' },
    { value: 'blink', label: 'Blink' },
  ],
};

export const TEMPLATE_PRESETS = {
  none: { label: 'No template' },
  exam_notice: { label: 'EXAMINATION', textColor: '#FFFFFF', backgroundColor: '#0B1F4B', accent: '#FFD400', fontFamily: 'sans' },
  holiday: { label: 'HOLIDAY', textColor: '#14532D', backgroundColor: '#ECFDF5', accent: '#16A34A', fontFamily: 'rounded' },
  event: { label: 'COLLEGE EVENT', textColor: '#FFFFFF', backgroundColor: '#4C1D95', accent: '#F0ABFC', fontFamily: 'rounded' },
  placement: { label: 'PLACEMENTS', textColor: '#FFFFFF', backgroundColor: '#064E3B', accent: '#34D399', fontFamily: 'sans' },
  department_notice: { label: 'DEPARTMENT NOTICE', textColor: '#0B1F4B', backgroundColor: '#F1F5F9', accent: '#2A4A8F', fontFamily: 'serif' },
  emergency_alert: { label: 'EMERGENCY', textColor: '#FFFFFF', backgroundColor: '#B91C1C', accent: '#FDE047', fontFamily: 'condensed' },
};

export const TEMPLATE_OPTIONS = Object.entries(TEMPLATE_PRESETS).map(([value, p]) => ({
  value,
  label: value === 'none' ? 'No template' : p.label.charAt(0) + p.label.slice(1).toLowerCase(),
}));

export const SCREEN_TYPES = [
  { value: 'outdoor_led', label: 'Outdoor LED display' },
  { value: 'indoor_led', label: 'Indoor LED display' },
  { value: 'scrolling_board', label: 'Scrolling LED board' },
  { value: 'digital_notice', label: 'Digital notice display' },
];

export const CONNECTION_TYPES = [
  { value: 'simulated', label: 'Simulated (browser)' },
  { value: 'lan', label: 'LAN (Ethernet)' },
  { value: 'wifi', label: 'Wi-Fi' },
  { value: 'usb', label: 'USB (file transfer)' },
  { value: 'rs485', label: 'RS-485 / serial' },
  { value: 'cellular', label: 'Cellular (4G)' },
  { value: 'other', label: 'Other' },
];

export const CONTROLLER_BRANDS = ['simulated', 'unknown', 'novastar', 'colorlight', 'huidu', 'linsn', 'onbon', 'other'];
export const CONTROLLER_PROTOCOLS = ['simulated', 'unknown', 'lan_http', 'lan_tcp', 'vendor_sdk', 'usb_file', 'other'];
export const DISPLAY_STATUSES = [
  { value: 'active', label: 'Active' },
  { value: 'maintenance', label: 'Maintenance' },
  { value: 'disabled', label: 'Disabled' },
];

export const DELIVERY_STATES = {
  queued: { label: 'Queued', cls: 'bg-slate-100 text-slate-700 ring-slate-200' },
  gateway_received: { label: 'Gateway received', cls: 'bg-sky-50 text-sky-800 ring-sky-200' },
  accepted_by_controller: { label: 'Controller accepted', cls: 'bg-indigo-50 text-indigo-800 ring-indigo-200' },
  display_confirmed: { label: 'Display confirmed', cls: 'bg-emerald-50 text-emerald-800 ring-emerald-200' },
  failed: { label: 'Failed', cls: 'bg-red-50 text-red-700 ring-red-200' },
  unknown: { label: 'Unknown', cls: 'bg-amber-50 text-amber-800 ring-amber-200' },
};

export const labelOf = (list, v) => list.find((x) => x.value === v)?.label || v;
```

### `frontend/src/components/led/LedDisplay.jsx`

**Purpose:** UPDATED. Fonts, images, videos, fit, logo, template header band, alignment.

```jsx
import { useEffect, useRef } from 'react';
import { FONT_STACKS, TEMPLATE_PRESETS } from '../../display/displayMeta.js';

/**
 * Renders ONE piece of LED content inside a box with the screen's aspect ratio.
 * Sizes are relative to the panel's pixel height (fontSizePx / heightPx), so the same item scales
 * identically on a phone, a laptop or a full-screen TV browser.
 *
 * Supports: scrolling and static text, images, videos, fonts, colours, alignment, templates
 * (header band + preset colours), college logo, dot-matrix look.
 * This is a VISUAL SIMULATION only. It never talks to an LED controller.
 */
export const DEFAULT_SETTINGS = {
  textColor: '#FFD400',
  backgroundColor: '#000000',
  fontSizePx: 48,
  fontWeight: 'bold',
  fontFamily: 'led_mono',
  animation: 'scroll_left',
  scrollSpeed: 5,
  durationSeconds: 30,
  textAlign: 'center',
  transition: 'fade',
  showLogo: false,
  logoPosition: 'left',
  mediaFit: 'contain',
};

function scrollSeconds(text, speed) {
  // Longer text and lower speed → longer pass. speed 1..10
  const base = 6 + (text?.length || 0) * 0.18;
  return Math.max(3, (base * (11 - (Number(speed) || 5))) / 5);
}

/** Merge template preset → defaults → explicit settings (explicit wins). */
export function resolveSettings(item) {
  const preset = TEMPLATE_PRESETS[item?.template] || {};
  const fromPreset = preset.textColor ? { textColor: preset.textColor, backgroundColor: preset.backgroundColor, fontFamily: preset.fontFamily } : {};
  return { ...DEFAULT_SETTINGS, ...fromPreset, ...(item?.displaySettings || {}) };
}

function MediaView({ type, url, fit, title, onReady, onError, muted = true }) {
  const ref = useRef(null);
  useEffect(() => {
    if (type !== 'video' || !ref.current) return;
    ref.current.play?.().catch(() => {}); // autoplay may need muted; we are muted
  }, [type, url]);
  if (!url) {
    return <span className="px-4 text-center text-[8cqh] text-slate-400">Media preview unavailable</span>;
  }
  const cls = `h-full w-full ${fit === 'cover' ? 'object-cover' : 'object-contain'}`;
  return type === 'image' ? (
    <img src={url} alt={title || 'Announcement image'} className={cls} onLoad={onReady} onError={onError} />
  ) : (
    <video ref={ref} src={url} className={cls} autoPlay muted={muted} loop playsInline onCanPlay={onReady} onError={onError} />
  );
}

export default function LedDisplay({
  item,
  dimensions = { widthPx: 384, heightPx: 96 },
  mediaUrl = null, // overrides item.media.url (e.g. a local blob in the studio)
  logoUrl = null,
  dotMatrix = true,
  fill = false,
  className = '',
  onMediaReady,
  onMediaError,
}) {
  const s = resolveSettings(item);
  const preset = TEMPLATE_PRESETS[item?.template] || {};
  const text = item?.text ?? item?.content?.text ?? '';
  const type = item?.contentType || 'scrolling_text';
  const heightPx = Math.max(8, Number(dimensions?.heightPx) || 96);
  const headerBand = Boolean(preset.label && preset.label !== 'No template' && item?.template !== 'none');
  const bandPct = headerBand ? Math.min(28, Math.max(14, (heightPx < 160 ? 26 : 14))) : 0;
  const relFont = Math.min(90 - bandPct, (Number(s.fontSizePx) / heightPx) * 100);
  const showLogo = Boolean(s.showLogo && logoUrl);
  const url = mediaUrl || item?.media?.url || item?.content?.mediaUrl || null;
  const dotted = dotMatrix && (type === 'scrolling_text' || type === 'static_text');

  const boxStyle = fill
    ? { width: '100%', height: '100%' }
    : { aspectRatio: `${dimensions?.widthPx || 384} / ${heightPx}`, width: '100%' };

  const textStyle = {
    color: s.textColor,
    fontSize: `${relFont}cqh`,
    fontWeight: s.fontWeight,
    fontFamily: FONT_STACKS[s.fontFamily] || FONT_STACKS.led_mono,
    lineHeight: 1.1,
  };

  let body;
  if (type === 'image' || type === 'video') {
    body = (
      <div className="relative flex h-full w-full items-center justify-center">
        <MediaView type={type} url={url} fit={s.mediaFit} title={item?.title} onReady={onMediaReady} onError={onMediaError} />
        {text && (
          <p className="absolute inset-x-0 bottom-0 bg-black/60 px-[2cqh] py-[1cqh] text-center" style={{ ...textStyle, fontSize: `${Math.min(relFont, 12)}cqh` }}>
            {text}
          </p>
        )}
      </div>
    );
  } else if (type === 'scrolling_text') {
    const dir = s.animation === 'scroll_right' ? 'led-marquee-right' : 'led-marquee-left';
    body = (
      <div className="w-full overflow-hidden">
        <span className="led-marquee" style={{ ...textStyle, animation: `${dir} ${scrollSeconds(text, s.scrollSpeed)}s linear infinite` }}>
          {text}
        </span>
      </div>
    );
  } else {
    const anim = s.animation === 'blink' ? 'led-blink 1s step-end infinite' : s.animation === 'fade' ? 'led-fade 3s ease-in-out infinite' : undefined;
    body = (
      <p className="w-full whitespace-pre-line break-words px-[3cqh]" style={{ ...textStyle, textAlign: s.textAlign, animation: anim }}>
        {text}
      </p>
    );
  }

  return (
    <div
      className={`relative flex flex-col overflow-hidden ${dotted ? 'led-dots' : ''} ${className}`}
      style={{ ...boxStyle, backgroundColor: s.backgroundColor, containerType: 'size' }}
    >
      {headerBand && (
        <div
          className="flex shrink-0 items-center justify-between px-[3cqh] font-bold uppercase tracking-wider"
          style={{ height: `${bandPct}%`, backgroundColor: preset.accent, color: s.backgroundColor, fontSize: `${bandPct * 0.55}cqh`, fontFamily: FONT_STACKS.sans }}
        >
          <span className="truncate">{preset.label}</span>
          {item?.isEmergency && <span aria-hidden>⚠</span>}
        </div>
      )}
      <div className="relative flex min-h-0 flex-1 items-center justify-center">
        {showLogo && (
          <img
            src={logoUrl}
            alt="College logo"
            className={`absolute top-1/2 z-10 h-[60%] max-h-[60%] w-auto -translate-y-1/2 object-contain ${s.logoPosition === 'right' ? 'right-[2cqh]' : 'left-[2cqh]'}`}
          />
        )}
        <div className={`flex h-full w-full items-center justify-center ${showLogo ? (s.logoPosition === 'right' ? 'pr-[22%]' : 'pl-[22%]') : ''}`}>{body}</div>
      </div>
    </div>
  );
}
```

### `frontend/src/components/led/DisplayEngine.jsx`

**Purpose:** NEW. Schedule windows on server time, emergency override, rotation by duration, transitions.

```jsx
import { useEffect, useMemo, useState } from 'react';
import LedDisplay, { resolveSettings } from './LedDisplay.jsx';

const PRIORITY = { low: 1, normal: 2, high: 3, emergency: 100 };

/**
 * What is playing right now (mirrors backend displayPolicy.buildPlaylist):
 * inside its start/end window; any active emergency overrides everything else;
 * ordered by emergency, priority, newest.
 */
export function currentItems(items, nowMs) {
  const live = items.filter((i) => (!i.startAt || new Date(i.startAt).getTime() <= nowMs) && (!i.endAt || new Date(i.endAt).getTime() > nowMs));
  const emergencies = live.filter((i) => i.isEmergency);
  return (emergencies.length ? emergencies : live).sort(
    (a, b) =>
      Number(b.isEmergency) - Number(a.isEmergency) ||
      (PRIORITY[b.priority] || 0) - (PRIORITY[a.priority] || 0) ||
      new Date(b.publishedAt || 0) - new Date(a.publishedAt || 0),
  );
}

const TRANSITION_CLASS = {
  fade: 'led-tr-fade',
  slide_left: 'led-tr-slide-left',
  slide_up: 'led-tr-slide-up',
  zoom: 'led-tr-zoom',
  none: '',
};

/**
 * Plays a playlist like a real LED controller would:
 *  - re-evaluates start/end windows every second (scheduled content starts/stops on time,
 *    even with no network)
 *  - rotates items using each item's display duration
 *  - animates the change with the item's transition
 * `clockOffsetMs` aligns the local clock with the server clock.
 */
export default function DisplayEngine({ items = [], dimensions, logoUrl, clockOffsetMs = 0, idle = null, onShowing }) {
  const [now, setNow] = useState(() => Date.now() + clockOffsetMs);
  const [index, setIndex] = useState(0);

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now() + clockOffsetMs), 1000);
    return () => clearInterval(t);
  }, [clockOffsetMs]);

  const playing = useMemo(() => currentItems(items, now), [items, now]);
  const key = playing.map((p) => p.id).join('|');
  const current = playing.length ? playing[index % playing.length] : null;

  // Reset rotation when the set of playing items changes.
  useEffect(() => setIndex(0), [key]);

  // Rotate by duration.
  useEffect(() => {
    if (playing.length <= 1 || !current) return undefined;
    const secs = Number(resolveSettings(current).durationSeconds) || 30;
    const t = setTimeout(() => setIndex((i) => (i + 1) % playing.length), secs * 1000);
    return () => clearTimeout(t);
  }, [current, playing.length]);

  useEffect(() => {
    onShowing?.(current);
  }, [current, onShowing]);

  if (!current) return idle;

  const transition = resolveSettings(current).transition;
  return (
    <div key={`${current.id}-${index}`} className={`h-full w-full ${TRANSITION_CLASS[transition] || ''}`}>
      <LedDisplay item={current} dimensions={dimensions} logoUrl={logoUrl} fill />
    </div>
  );
}
```

### `frontend/src/components/led/DeliveryBadge.jsx`

**Purpose:** NEW. Delivery state badge.

```jsx
import { DELIVERY_STATES } from '../../display/displayMeta.js';

/**
 * Delivery state of one publish attempt on one screen.
 * "(simulated)" is shown for browser-simulator deliveries so they are never mistaken for a
 * physical LED update. The label comes from the server when available.
 */
export default function DeliveryBadge({ state, label, isSimulated }) {
  const meta = DELIVERY_STATES[state] || DELIVERY_STATES.unknown;
  const text = label || `${meta.label}${isSimulated ? ' (simulated)' : ''}`;
  return <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${meta.cls}`}>{text}</span>;
}
```

### `frontend/src/index.css`

**Purpose:** UPDATED. Transition keyframes and display-page styles.

```css
@import "tailwindcss";

@theme {
  --font-sans: "Inter", ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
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
```

### `frontend/src/realtime/socketUrl.js`

**Purpose:** NEW. Shared Socket.IO URL and media URL helper.

```javascript
import { API_BASE_URL } from '../api/client.js';

/**
 * Socket.IO server URL: VITE_SOCKET_URL, else the API origin (VITE_API_URL without "/api"),
 * else the page origin (development: Vite proxies /socket.io to the backend).
 */
export function socketUrl() {
  if (import.meta.env.VITE_SOCKET_URL) return import.meta.env.VITE_SOCKET_URL;
  if (/^https?:\/\//.test(API_BASE_URL)) return new URL(API_BASE_URL).origin;
  return window.location.origin;
}

/** Absolute URL for a server-relative media link ("/api/media/…") when the API is on another origin. */
export function absoluteMediaUrl(url) {
  if (!url || /^(https?:|blob:|data:)/.test(url)) return url;
  if (/^https?:\/\//.test(API_BASE_URL)) return new URL(url, new URL(API_BASE_URL).origin).toString();
  return url;
}
```

### `frontend/src/realtime/RealtimeProvider.jsx`

**Purpose:** UPDATED. Screen, delivery, gateway, publish and emergency events.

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
  const { status } = useAuth();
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
    if (status !== 'authenticated') return undefined;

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
    ]) {
      socket.on(event, (payload) => dispatch(event, payload));
    }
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
  }, [status, dispatch, toast]);

  const value = useMemo(() => ({ connected, unreadCount, setUnreadCount, subscribe }), [connected, unreadCount, subscribe]);
  return <RealtimeContext.Provider value={value}>{children}</RealtimeContext.Provider>;
}
```

### `frontend/src/api/endpoints.js`

**Purpose:** UPDATED. screensApi (register/edit/keys/history/monitoring), displayApi, gatewaysApi, referenceApi, mediaApi.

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
```

### `frontend/src/App.jsx`

**Purpose:** UPDATED. /display/:slug and the new screen pages with permission guards.

```jsx
import { Navigate, Route, Routes } from 'react-router-dom';
import { PERM } from './auth/permissions.js';
import { useAuth } from './auth/useAuth.js';
import ProtectedRoute from './components/auth/ProtectedRoute.jsx';
import AppLayout from './components/layout/AppLayout.jsx';
import DashboardPage from './pages/DashboardPage.jsx';
import LoginPage from './pages/LoginPage.jsx';
import NotFoundPage from './pages/NotFoundPage.jsx';
import ProfilePage from './pages/ProfilePage.jsx';
import ScreenDetailsPage from './pages/ScreenDetailsPage.jsx';
import ScreensPage from './pages/ScreensPage.jsx';
import NotificationsPage from './pages/NotificationsPage.jsx';
import UsersPage from './pages/UsersPage.jsx';
import AnnouncementReviewPage from './pages/approvals/AnnouncementReviewPage.jsx';
import ApprovalDashboardPage from './pages/approvals/ApprovalDashboardPage.jsx';
import ApprovalHistoryPage from './pages/approvals/ApprovalHistoryPage.jsx';
import PendingApprovalsPage from './pages/approvals/PendingApprovalsPage.jsx';
import AnnouncementDetailsPage from './pages/announcements/AnnouncementDetailsPage.jsx';
import AnnouncementFormPage from './pages/announcements/AnnouncementFormPage.jsx';
import AnnouncementHistoryPage from './pages/announcements/AnnouncementHistoryPage.jsx';
import AnnouncementsPage from './pages/announcements/AnnouncementsPage.jsx';
import LiveDisplayPage from './pages/display/LiveDisplayPage.jsx';
import DisplayHistoryPage from './pages/screens/DisplayHistoryPage.jsx';
import PreviewStudioPage from './pages/screens/PreviewStudioPage.jsx';
import ScreenControlPage from './pages/screens/ScreenControlPage.jsx';
import ScreenFormPage from './pages/screens/ScreenFormPage.jsx';
import ScreenMonitoringPage from './pages/screens/ScreenMonitoringPage.jsx';
import SimulatorIndexPage from './pages/simulator/SimulatorIndexPage.jsx';

/** Viewers have no dashboard; send them to announcements instead. */
function Home() {
  const { can } = useAuth();
  return can(PERM.DASHBOARD_READ) ? <DashboardPage /> : <Navigate to="/announcements" replace />;
}

export default function App() {
  return (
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
  );
}
```

### `frontend/src/components/layout/AppLayout.jsx`

**Purpose:** UPDATED. Publish, Monitoring and Studio navigation.

```jsx
import { Activity, Bell, ClipboardCheck, LayoutDashboard, LogOut, Megaphone, Monitor, MonitorPlay, Palette, Send, UserCircle2, Users } from 'lucide-react';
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
  { to: '/approvals', label: 'Approvals', icon: ClipboardCheck, perm: PERM.ANN_APPROVE, mobile: true },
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

## Frontend — pages

### `frontend/src/pages/display/LiveDisplayPage.jsx`

**Purpose:** NEW. Live simulated display per screen (replaces simulator/LedSimulatorPage.jsx, now deleted; /simulator/:id still works).

```jsx
import { Maximize2, Wrench, WifiOff } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { io } from 'socket.io-client';
import { displayApi } from '../../api/endpoints.js';
import DisplayEngine from '../../components/led/DisplayEngine.jsx';
import { absoluteMediaUrl, socketUrl } from '../../realtime/socketUrl.js';

/**
 * LIVE SIMULATED DISPLAY PAGE  —  /display/:slug   (e.g. /display/main-gate, /display/cse)
 *
 * Open this full-screen on a TV / monitor / phone to stand in for a campus LED screen.
 *  - Loads the screen's approved, published content over REST, then stays in sync over
 *    Socket.IO (namespace "/display").
 *  - Plays scheduled items when their window opens and drops them when it ends, using the
 *    server clock — even while the network is down.
 *  - Acknowledges every pushed item ({ accepted, rendered }) so the backend can record
 *    "Display confirmed (simulated)". It never claims to be a physical LED.
 *  - Survives interruptions: keeps showing the last content (also cached locally) and
 *    reconnects automatically.
 * Screens with a display key must be opened as /display/<slug>?key=<key>.
 */
const HEARTBEAT_MS = 30000;
const CACHE_PREFIX = 'display-feed:';

function readCache(slug) {
  try {
    const raw = window.localStorage.getItem(CACHE_PREFIX + slug);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}
function writeCache(slug, feed) {
  try {
    window.localStorage.setItem(CACHE_PREFIX + slug, JSON.stringify(feed));
  } catch {
    // storage full or blocked (private mode) — the page still works without it
  }
}

function withAbsoluteMedia(item) {
  return item?.media?.url ? { ...item, media: { ...item.media, url: absoluteMediaUrl(item.media.url) } } : item;
}

/** Wait until an image/video can be shown, so "rendered" in the ack is true. */
function preloadMedia(item, timeoutMs = 8000) {
  const media = item?.media;
  if (!media?.url || (item.contentType !== 'image' && item.contentType !== 'video')) return Promise.resolve(true);
  return new Promise((resolve) => {
    const done = (ok) => {
      clearTimeout(timer);
      resolve(ok);
    };
    const timer = setTimeout(() => done(false), timeoutMs);
    if (item.contentType === 'image') {
      const img = new Image();
      img.onload = () => done(true);
      img.onerror = () => done(false);
      img.src = media.url;
    } else {
      const v = document.createElement('video');
      v.preload = 'auto';
      v.muted = true;
      v.oncanplay = () => done(true);
      v.onerror = () => done(false);
      v.src = media.url;
    }
  });
}

function useClock(timeZone, offsetMs) {
  const [now, setNow] = useState(() => new Date(Date.now() + offsetMs));
  useEffect(() => {
    const t = setInterval(() => setNow(new Date(Date.now() + offsetMs)), 1000);
    return () => clearInterval(t);
  }, [offsetMs]);
  const fmt = (opts) => {
    try {
      return new Intl.DateTimeFormat('en-IN', { timeZone, ...opts }).format(now);
    } catch {
      return new Intl.DateTimeFormat('en-IN', opts).format(now);
    }
  };
  return {
    time: fmt({ hour: '2-digit', minute: '2-digit', second: '2-digit' }),
    date: fmt({ weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }),
  };
}

export default function LiveDisplayPage() {
  const { slug, screenId } = useParams(); // /display/:slug, or legacy /simulator/:screenId
  const ident = slug || screenId;
  const [params] = useSearchParams();
  const key = params.get('key') || undefined;

  const [feed, setFeed] = useState(() => readCache(ident));
  const [fromCache, setFromCache] = useState(() => Boolean(readCache(ident)));
  const [fatal, setFatal] = useState(null);
  const [conn, setConn] = useState('connecting'); // connecting | live | reconnecting | offline
  const [clockOffsetMs, setClockOffsetMs] = useState(0);
  const socketRef = useRef(null);
  const feedRef = useRef(feed);
  feedRef.current = feed;

  const applyFeed = useCallback(
    (next) => {
      if (!next) return;
      const normalised = { ...next, playlist: (next.playlist || []).map(withAbsoluteMedia) };
      if (normalised.branding?.logoUrl) normalised.branding = { ...normalised.branding, logoUrl: absoluteMediaUrl(normalised.branding.logoUrl) };
      if (next.serverTime) setClockOffsetMs(new Date(next.serverTime).getTime() - Date.now());
      feedRef.current = normalised;
      setFeed(normalised);
      setFromCache(false);
      setFatal(null);
      writeCache(ident, normalised);
    },
    [ident],
  );

  // 1) Initial REST load (also the fallback while the socket is down).
  useEffect(() => {
    const controller = new AbortController();
    displayApi
      .feed(ident, key, { signal: controller.signal })
      .then(({ data }) => applyFeed(data))
      .catch((err) => {
        if (controller.signal.aborted) return;
        if (err.status === 404) setFatal('This display was not found, or the display key is missing or wrong.');
        else setConn('offline');
      });
    return () => controller.abort();
  }, [ident, key, applyFeed]);

  // 2) Live connection.
  useEffect(() => {
    const socket = io(`${socketUrl()}/display`, {
      path: '/socket.io',
      auth: { screen: ident, key },
      reconnectionDelayMax: 10000,
    });
    socketRef.current = socket;

    socket.on('connect', () => setConn('live'));
    socket.on('disconnect', () => setConn('reconnecting'));
    socket.io.on('reconnect_attempt', () => setConn('reconnecting'));
    socket.on('connect_error', (err) => {
      if (err?.data?.code === 'DISPLAY_NOT_FOUND') {
        setFatal('This display was not found, or the display key is missing or wrong.');
        socket.disconnect(); // a wrong key will not fix itself
        return;
      }
      setConn((c) => (c === 'live' ? 'reconnecting' : 'offline'));
    });

    // Full state (on connect, after removals/expiry/branding changes, scheduled starts).
    socket.on('display:sync', (data) => applyFeed(data));

    // One newly published item: show it, then acknowledge what actually happened.
    socket.on('display:content', async (rawItem, ack) => {
      const item = withAbsoluteMedia(rawItem);
      const prev = feedRef.current;
      const status = prev?.screen?.displayStatus;
      const accepted = Boolean(prev) && (!status || status === 'active');
      const reason = !prev ? 'Display not initialised yet' : accepted ? '' : `Screen is in ${status} mode`;
      if (accepted) {
        const rest = (prev.playlist || []).filter((p) => p.id !== item.id && p.announcementId !== item.announcementId);
        const next = { ...prev, playlist: [...rest, item] };
        feedRef.current = next;
        setFeed(next);
        writeCache(ident, next);
      }
      const rendered = accepted ? await preloadMedia(item) : false;
      if (typeof ack === 'function') ack({ accepted, rendered, reason, at: new Date().toISOString(), receiver: 'browser-simulator' });
    });

    const hb = setInterval(() => socket.connected && socket.emit('display:heartbeat'), HEARTBEAT_MS);
    return () => {
      clearInterval(hb);
      socket.removeAllListeners();
      socket.io.off('reconnect_attempt');
      socket.disconnect();
      socketRef.current = null;
    };
  }, [ident, key, applyFeed]);

  useEffect(() => {
    document.title = feed?.screen ? `[SIMULATION] ${feed.screen.name}` : 'Campus display (simulation)';
  }, [feed]);

  const timezone = feed?.screen?.timezone || 'Asia/Kolkata';
  const clock = useClock(timezone, clockOffsetMs);
  const items = useMemo(() => feed?.playlist || [], [feed]);
  const enterFullscreen = () => document.documentElement.requestFullscreen?.().catch(() => {});

  if (fatal && !feed) {
    return (
      <div className="flex h-full items-center justify-center bg-black p-6 text-center text-slate-300">
        <div>
          <p className="text-lg font-semibold text-red-400">Display cannot be loaded</p>
          <p className="mt-2 text-sm">{fatal}</p>
        </div>
      </div>
    );
  }
  if (!feed) {
    return (
      <div className="flex h-full items-center justify-center bg-black text-sm text-slate-500">
        {conn === 'offline' ? 'Cannot reach the server — retrying…' : 'Connecting to display feed…'}
      </div>
    );
  }

  const s = feed.screen;
  const portrait = s.orientation === 'portrait';
  const maintenance = s.displayStatus && s.displayStatus !== 'active';
  const idle = (
    <div className="led-dots relative flex h-full w-full flex-col items-center justify-center bg-black text-center font-led" style={{ containerType: 'size' }}>
      {feed.branding?.collegeName && <p className="text-[6cqh] font-bold text-amber-200/90">{feed.branding.collegeName}</p>}
      <p className="text-[14cqh] font-bold text-amber-300">{clock.time}</p>
      <p className="mt-[2cqh] text-[5cqh] text-amber-200/80">{clock.date}</p>
    </div>
  );

  return (
    <div className="display-root group relative flex h-full w-full items-center justify-center bg-black">
      {/* Keep the screen's aspect ratio (letterbox) so the preview matches the real panel shape. */}
      <div
        className="relative max-h-full max-w-full"
        style={{
          aspectRatio: `${s.dimensions?.widthPx || 16} / ${s.dimensions?.heightPx || 9}`,
          width: portrait ? 'auto' : '100%',
          height: portrait ? '100%' : 'auto',
        }}
      >
        {maintenance ? (
          <div className="flex h-full w-full flex-col items-center justify-center gap-3 bg-slate-900 text-center text-slate-300" style={{ containerType: 'size' }}>
            <Wrench className="h-[12cqh] w-[12cqh] text-amber-400" aria-hidden />
            <p className="text-[6cqh] font-semibold">{s.displayStatus === 'maintenance' ? 'Under maintenance' : 'Display disabled'}</p>
          </div>
        ) : (
          <DisplayEngine items={items} dimensions={s.dimensions} logoUrl={feed.branding?.logoUrl} clockOffsetMs={clockOffsetMs} idle={idle} />
        )}
      </div>

      {/* Always-visible marker: a browser simulation is never a physical LED screen. */}
      <div className="pointer-events-none absolute left-2 top-2 rounded bg-violet-600/90 px-2 py-0.5 font-sans text-[11px] font-bold uppercase tracking-wider text-white">
        Simulation · {s.name}
        {s.isDemo ? ' · Demo' : ''}
      </div>

      {conn !== 'live' && (
        <div className="absolute right-2 top-2 flex items-center gap-1 rounded bg-red-600/90 px-2 py-0.5 font-sans text-[11px] font-semibold text-white" role="status">
          <WifiOff className="h-3 w-3" aria-hidden />
          {conn === 'connecting' ? 'Connecting…' : 'Connection lost — showing last content, reconnecting'}
          {fromCache ? ' (cached)' : ''}
        </div>
      )}

      <button
        type="button"
        onClick={enterFullscreen}
        className="absolute bottom-3 right-3 rounded-lg bg-white/10 p-2 text-white opacity-0 transition group-hover:opacity-100 focus:opacity-100"
        aria-label="Enter full screen"
      >
        <Maximize2 className="h-4 w-4" />
      </button>
    </div>
  );
}
```

### `frontend/src/pages/ScreensPage.jsx`

**Purpose:** UPDATED. LED Screen Management dashboard with multi-select publishing.

```jsx
import { Activity, CheckSquare, ChevronRight, History, MapPin, Monitor, MonitorPlay, Plus, Radio, Search, Send, Square } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { screensApi } from '../api/endpoints.js';
import { PERM } from '../auth/permissions.js';
import { useAuth } from '../auth/useAuth.js';
import { StatCard } from '../components/ui/Card.jsx';
import { EmptyState, ErrorState, LoadingState } from '../components/ui/States.jsx';
import StatusBadge from '../components/ui/StatusBadge.jsx';
import { SCREEN_TYPES, labelOf } from '../display/displayMeta.js';
import { useApi } from '../hooks/useApi.js';
import { useLiveEvent } from '../realtime/RealtimeContext.js';
import { humanize, timeAgo } from '../utils/format.js';

/**
 * LED SCREEN MANAGEMENT DASHBOARD  —  /screens
 * All registered screens with live connectivity, current content, last update, location,
 * controller and gateway status. Operators can multi-select screens and continue to
 * Multiple Screen Control to publish an approved announcement to them.
 */
const STATUS_FILTERS = [
  { value: '', label: 'All' },
  { value: 'online', label: 'Online' },
  { value: 'offline', label: 'Offline' },
  { value: 'unknown', label: 'Unknown' },
];

function useDebounced(value, ms = 300) {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}

export function GatewayChip({ screen }) {
  if (!screen.gateway) return <span className="text-xs text-slate-400">No gateway</span>;
  const gw = screen.gateway;
  const tone = gw.isSimulated ? 'text-violet-700' : gw.status === 'online' ? 'text-emerald-700' : gw.status === 'offline' ? 'text-red-700' : 'text-slate-500';
  return (
    <span className={`inline-flex items-center gap-1 text-xs ${tone}`}>
      <Radio className="h-3 w-3" aria-hidden /> {gw.name} · {gw.isSimulated ? 'simulated' : gw.status}
    </span>
  );
}

export default function ScreensPage() {
  const { can } = useAuth();
  const navigate = useNavigate();
  const [status, setStatus] = useState('');
  const [screenType, setScreenType] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState([]);
  const debouncedSearch = useDebounced(search);
  const canPublish = can(PERM.ANN_PUBLISH);

  useEffect(() => setPage(1), [status, screenType, debouncedSearch]);

  const { data, meta, error, loading, reload } = useApi(
    (opts) => screensApi.list({ status: status || undefined, screenType: screenType || undefined, search: debouncedSearch || undefined, page, limit: 24 }, opts),
    [status, screenType, debouncedSearch, page],
    { pollMs: 30000 },
  );

  // Live: refresh when a screen connects/disconnects, gets content or a delivery changes.
  useLiveEvent(['screen:online', 'screen:offline', 'screen:status', 'gateway:status', 'announcement:published'], () => reload());

  const toggle = (id) => setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));
  const allOnPage = (data || []).map((s) => s._id);
  const allSelected = allOnPage.length > 0 && allOnPage.every((id) => selected.includes(id));

  const counts = (data || []).reduce(
    (acc, s) => {
      acc[s.connectionStatus] = (acc[s.connectionStatus] || 0) + 1;
      if (s.currentContent) acc.showing += 1;
      return acc;
    },
    { online: 0, offline: 0, unknown: 0, showing: 0 },
  );

  return (
    <div className="space-y-4 pb-20 md:pb-0">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900 sm:text-2xl">LED Screen Management</h1>
          <p className="text-sm text-slate-500">Every campus screen, its connection and what it is showing</p>
        </div>
        <div className="flex flex-wrap gap-2 text-sm">
          {can(PERM.SCREENS_MONITOR) && (
            <>
              <Link to="/screens/monitoring" className="inline-flex items-center gap-1.5 rounded-lg bg-white px-3 py-2 font-medium text-slate-700 ring-1 ring-slate-200 hover:bg-slate-50">
                <Activity className="h-4 w-4" aria-hidden /> Monitoring
              </Link>
              <Link to="/screens/history" className="inline-flex items-center gap-1.5 rounded-lg bg-white px-3 py-2 font-medium text-slate-700 ring-1 ring-slate-200 hover:bg-slate-50">
                <History className="h-4 w-4" aria-hidden /> Display history
              </Link>
            </>
          )}
          {can(PERM.SCREENS_MANAGE) && (
            <Link to="/screens/new" className="inline-flex items-center gap-1.5 rounded-lg bg-navy-900 px-3 py-2 font-medium text-white hover:bg-navy-800">
              <Plus className="h-4 w-4" aria-hidden /> Register screen
            </Link>
          )}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatCard label="Screens" value={meta?.total ?? '—'} icon={Monitor} hint="matching filters" />
        <StatCard label="Online" value={counts.online} icon={Activity} tone="green" hint="on this page" />
        <StatCard label="Offline / unknown" value={counts.offline + counts.unknown} icon={Activity} tone="red" hint="on this page" />
        <StatCard label="Showing content" value={counts.showing} icon={MonitorPlay} tone="amber" hint="on this page" />
      </div>

      <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
        <label className="relative flex-1">
          <span className="sr-only">Search screens</span>
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by name, building, location or screen ID"
            className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm outline-none focus:border-navy-500 focus:ring-2 focus:ring-navy-100"
          />
        </label>
        <select value={screenType} onChange={(e) => setScreenType(e.target.value)} className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm" aria-label="Screen type">
          <option value="">All screen types</option>
          {SCREEN_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
        </select>
        <div className="flex gap-1 overflow-x-auto rounded-lg bg-white p-1 ring-1 ring-slate-200" role="tablist" aria-label="Filter by status">
          {STATUS_FILTERS.map((f) => (
            <button
              key={f.value}
              type="button"
              role="tab"
              aria-selected={status === f.value}
              onClick={() => setStatus(f.value)}
              className={`whitespace-nowrap rounded-md px-3 py-1.5 text-sm font-medium ${status === f.value ? 'bg-navy-900 text-white' : 'text-slate-600 hover:bg-slate-100'}`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {canPublish && data?.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-navy-50 px-4 py-2.5 text-sm ring-1 ring-navy-100">
          <button type="button" onClick={() => setSelected(allSelected ? selected.filter((id) => !allOnPage.includes(id)) : [...new Set([...selected, ...allOnPage])])} className="inline-flex items-center gap-1.5 font-medium text-navy-800">
            {allSelected ? <CheckSquare className="h-4 w-4" aria-hidden /> : <Square className="h-4 w-4" aria-hidden />}
            {allSelected ? 'Clear page selection' : 'Select all on page'}
          </button>
          <span className="text-navy-700">{selected.length} selected</span>
          <button
            type="button"
            disabled={!selected.length}
            onClick={() => navigate(`/screens/control?screens=${selected.join(',')}`)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-navy-900 px-3 py-1.5 font-medium text-white disabled:opacity-50"
          >
            <Send className="h-4 w-4" aria-hidden /> Publish approved announcement
          </button>
        </div>
      )}

      {loading && <LoadingState label="Loading screens…" />}
      {error && <ErrorState error={error} onRetry={reload} />}
      {data && data.length === 0 && (
        <EmptyState
          title="No screens found"
          description={search || status || screenType ? 'Try a different search or filter.' : 'Register a screen, or run `npm run seed` in the backend to create the demo screens.'}
          icon={Monitor}
        />
      )}

      {data && data.length > 0 && (
        <ul className="grid gap-3 md:grid-cols-2 2xl:grid-cols-3">
          {data.map((s) => {
            const isSel = selected.includes(s._id);
            return (
              <li key={s._id} className={`rounded-2xl bg-white p-4 shadow-sm ring-1 transition ${isSel ? 'ring-2 ring-navy-500' : 'ring-slate-200/70'}`}>
                <div className="flex items-start gap-3">
                  {canPublish ? (
                    <input type="checkbox" className="mt-1.5" checked={isSel} onChange={() => toggle(s._id)} aria-label={`Select ${s.name}`} />
                  ) : (
                    <span className="rounded-xl bg-navy-50 p-2 text-navy-700"><Monitor className="h-5 w-5" aria-hidden /></span>
                  )}
                  <Link to={`/screens/${s._id}`} className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <p className="truncate font-semibold text-slate-900">{s.name}</p>
                      {s.isDemo && <StatusBadge status="demo" label="Demo" />}
                      <StatusBadge status={s.integrationMode} />
                      {s.displayStatus !== 'active' && <StatusBadge status="connecting" label={humanize(s.displayStatus)} />}
                    </div>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {s.code} · {labelOf(SCREEN_TYPES, s.screenType)} · {s.dimensions?.widthPx}×{s.dimensions?.heightPx}
                    </p>
                    <p className="mt-0.5 flex items-center gap-1 truncate text-xs text-slate-500">
                      <MapPin className="h-3 w-3 shrink-0" aria-hidden />
                      {[s.building, s.location].filter(Boolean).join(' · ') || 'No location set'}
                    </p>
                  </Link>
                  <div className="flex flex-col items-end gap-2">
                    <StatusBadge status={s.connectionStatus} />
                    <ChevronRight className="h-4 w-4 text-slate-300" aria-hidden />
                  </div>
                </div>
                <div className="mt-3 space-y-1 border-t border-slate-100 pt-3 text-xs">
                  <p className="truncate text-slate-700">
                    <span className="text-slate-400">Now showing: </span>
                    {s.currentContent ? (
                      <span className={s.currentContent.isEmergency ? 'font-semibold text-red-700' : 'font-medium'}>{s.currentContent.title}</span>
                    ) : (
                      <span className="text-slate-400">nothing (idle clock)</span>
                    )}
                    {s.nowPlayingCount > 1 && <span className="text-slate-400"> +{s.nowPlayingCount - 1} in rotation</span>}
                    {s.upcomingCount > 0 && <span className="text-slate-400"> · {s.upcomingCount} upcoming</span>}
                  </p>
                  <p className="text-slate-500">
                    Last update: {timeAgo(s.lastContentUpdateAt)} · Controller: {humanize(s.controller?.brand)}
                    {s.controller?.model ? ` ${s.controller.model}` : ''}
                  </p>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <GatewayChip screen={s} />
                    {s.integrationMode === 'simulated' && (
                      <a href={s.displayUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-medium text-navy-700 hover:underline">
                        <MonitorPlay className="h-3.5 w-3.5" aria-hidden /> Open display{s.liveReceivers ? ` (${s.liveReceivers} open)` : ''}
                      </a>
                    )}
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {meta && meta.totalPages > 1 && (
        <nav className="flex items-center justify-center gap-3 text-sm" aria-label="Pagination">
          <button type="button" disabled={page <= 1} onClick={() => setPage((p) => p - 1)} className="rounded-lg bg-white px-3 py-1.5 ring-1 ring-slate-200 disabled:opacity-50">Previous</button>
          <span className="text-slate-500">Page {meta.page} of {meta.totalPages}</span>
          <button type="button" disabled={page >= meta.totalPages} onClick={() => setPage((p) => p + 1)} className="rounded-lg bg-white px-3 py-1.5 ring-1 ring-slate-200 disabled:opacity-50">Next</button>
        </nav>
      )}
    </div>
  );
}
```

### `frontend/src/pages/ScreenDetailsPage.jsx`

**Purpose:** UPDATED. Now playing/upcoming with removal, deliveries with retry, display key, all screen details.

```jsx
import { ArrowLeft, Copy, ExternalLink, History, Info, KeyRound, MonitorPlay, Pencil, RotateCcw, Send, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { displayApi, screensApi } from '../api/endpoints.js';
import { PERM } from '../auth/permissions.js';
import { useAuth } from '../auth/useAuth.js';
import DeliveryBadge from '../components/led/DeliveryBadge.jsx';
import LedDisplay from '../components/led/LedDisplay.jsx';
import { Card } from '../components/ui/Card.jsx';
import Dialog from '../components/ui/Dialog.jsx';
import { Button } from '../components/ui/Form.jsx';
import { ErrorState, LoadingState } from '../components/ui/States.jsx';
import StatusBadge from '../components/ui/StatusBadge.jsx';
import { useToast } from '../components/ui/ToastContext.js';
import { CONNECTION_TYPES, SCREEN_TYPES, labelOf } from '../display/displayMeta.js';
import { useApi } from '../hooks/useApi.js';
import { useLiveEvent } from '../realtime/RealtimeContext.js';
import { absoluteMediaUrl } from '../realtime/socketUrl.js';
import { formatWindow } from '../utils/datetime.js';
import { formatDateTime, humanize, timeAgo } from '../utils/format.js';

function Row({ label, children }) {
  return (
    <div className="flex items-start justify-between gap-4 py-2 text-sm">
      <dt className="text-slate-500">{label}</dt>
      <dd className="text-right font-medium text-slate-800">{children || '—'}</dd>
    </div>
  );
}

const RETRYABLE = new Set(['failed', 'unknown']);

export default function ScreenDetailsPage() {
  const { id } = useParams();
  const { can } = useAuth();
  const toast = useToast();
  const screen = useApi((opts) => screensApi.get(id, opts), [id]);
  const status = useApi((opts) => screensApi.status(id, opts), [id], { pollMs: 15000 });
  const [busy, setBusy] = useState('');
  const [newKey, setNewKey] = useState(null);
  const [confirmRemove, setConfirmRemove] = useState(null);

  useLiveEvent(['screen:online', 'screen:offline', 'screen:status', 'delivery:update', 'gateway:status'], (payload) => {
    const sid = payload?.screenId || payload?.screen?._id;
    if (!sid || sid === id) {
      screen.reload();
      status.reload();
    }
  });

  if (screen.loading) return <LoadingState label="Loading screen…" />;
  if (screen.error) {
    return (
      <div className="space-y-4">
        <BackLink />
        <ErrorState error={screen.error} onRetry={screen.reload} />
      </div>
    );
  }

  const s = screen.data;
  const st = status.data;
  const tz = s.campus?.timezone;
  const canManage = can(PERM.SCREENS_MANAGE);
  const canPublish = can(PERM.ANN_PUBLISH);
  const fullDisplayUrl = `${window.location.origin}${s.displayUrl}`;

  const run = async (label, fn, okMsg) => {
    setBusy(label);
    try {
      const r = await fn();
      if (okMsg) toast.success(okMsg);
      screen.reload();
      status.reload();
      return r;
    } catch (err) {
      toast.error(err.message);
      return null;
    } finally {
      setBusy('');
    }
  };

  const issueKey = async () => {
    const r = await run('key', () => screensApi.issueDisplayKey(id));
    if (r) setNewKey(r.data.key);
  };
  const copy = (text) => navigator.clipboard?.writeText(text).then(() => toast.success('Copied.'), () => toast.error('Copy failed — select and copy manually.'));

  return (
    <div className="space-y-4 pb-20 md:pb-0">
      <BackLink />
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900 sm:text-2xl">{s.name}</h1>
          <p className="text-sm text-slate-500">
            {s.code} · {labelOf(SCREEN_TYPES, s.screenType)} · {s.displayUrl}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {s.isDemo && <StatusBadge status="demo" label="Demo record" />}
          <StatusBadge status={s.integrationMode} />
          {s.displayStatus !== 'active' && <StatusBadge status="connecting" label={humanize(s.displayStatus)} />}
          <StatusBadge status={st?.connectionStatus || s.connectionStatus} />
        </div>
      </div>

      <p className="flex items-start gap-2 rounded-xl bg-navy-50 px-4 py-3 text-sm text-navy-800 ring-1 ring-navy-100">
        <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
        {st?.note || s.statusNote}
      </p>

      <div className="flex flex-wrap gap-2 text-sm">
        {s.integrationMode === 'simulated' && (
          <a href={s.displayUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 rounded-lg bg-navy-900 px-4 py-2 font-medium text-white hover:bg-navy-800">
            <MonitorPlay className="h-4 w-4" aria-hidden /> Open simulated display <ExternalLink className="h-3.5 w-3.5 opacity-70" aria-hidden />
          </a>
        )}
        {canPublish && s.displayStatus === 'active' && (
          <Link to={`/screens/control?screens=${s._id}`} className="inline-flex items-center gap-2 rounded-lg bg-white px-4 py-2 font-medium text-slate-700 ring-1 ring-slate-200 hover:bg-slate-50">
            <Send className="h-4 w-4" aria-hidden /> Publish to this screen
          </Link>
        )}
        {can(PERM.SCREENS_MONITOR) && (
          <Link to={`/screens/history?screen=${s._id}`} className="inline-flex items-center gap-2 rounded-lg bg-white px-4 py-2 font-medium text-slate-700 ring-1 ring-slate-200 hover:bg-slate-50">
            <History className="h-4 w-4" aria-hidden /> Display history
          </Link>
        )}
        {canManage && (
          <Link to={`/screens/${s._id}/edit`} className="inline-flex items-center gap-2 rounded-lg bg-white px-4 py-2 font-medium text-slate-700 ring-1 ring-slate-200 hover:bg-slate-50">
            <Pencil className="h-4 w-4" aria-hidden /> Edit screen
          </Link>
        )}
      </div>

      <Card title={`Content on this screen (${s.activeContent?.length || 0})`}>
        {!s.activeContent?.length && <p className="text-sm text-slate-500">Nothing published. The display shows the idle clock.</p>}
        <ul className="divide-y divide-slate-100">
          {(s.activeContent || []).map((c) => (
            <li key={c.id} className="flex flex-col gap-3 py-3 sm:flex-row sm:items-center">
              <div className="w-full shrink-0 overflow-hidden rounded-lg bg-slate-900 p-1 sm:w-48">
                <LedDisplay item={{ ...c, media: c.media ? { ...c.media, url: absoluteMediaUrl(c.media.url) } : null }} dimensions={s.dimensions} />
              </div>
              <div className="min-w-0 flex-1 text-sm">
                <div className="flex flex-wrap items-center gap-1.5">
                  <Link to={`/announcements/${c.announcementId}`} className="font-medium text-slate-900 hover:underline">{c.title}</Link>
                  {c.isEmergency && <span className="rounded bg-red-600 px-1.5 text-[10px] font-bold uppercase text-white">Emergency</span>}
                  <span className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${c.playingNow ? 'bg-emerald-50 text-emerald-700' : 'bg-violet-50 text-violet-700'}`}>{c.playingNow ? 'Playing now' : 'Upcoming'}</span>
                </div>
                <p className="text-xs text-slate-500">{humanize(c.contentType)} · {formatWindow(c.startAt, c.endAt)}</p>
              </div>
              {canPublish && (
                <Button variant="secondary" className="!px-3 !py-1.5" onClick={() => setConfirmRemove(c)} disabled={Boolean(busy)}>
                  <Trash2 className="h-4 w-4" aria-hidden /> Remove
                </Button>
              )}
            </li>
          ))}
        </ul>
      </Card>

      <Card title="Recent deliveries" action={can(PERM.SCREENS_MONITOR) && <Link to={`/screens/history?screen=${s._id}`} className="text-xs font-medium text-navy-700 hover:underline">View all</Link>}>
        {!s.recentDeliveries?.length && <p className="text-sm text-slate-500">No publishing attempts yet.</p>}
        <ul className="divide-y divide-slate-100">
          {(s.recentDeliveries || []).map((d) => (
            <li key={d._id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
              <div className="min-w-0">
                <p className="truncate font-medium text-slate-800">{d.announcement?.title}</p>
                <p className="text-xs text-slate-500">
                  {formatDateTime(d.createdAt, tz)} · {d.initiatedBy?.name || 'system'}
                  {d.errorMessage ? ` · ${d.errorMessage}` : ''}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <DeliveryBadge state={d.state} label={d.stateLabel} isSimulated={d.isSimulated} />
                {canPublish && RETRYABLE.has(d.state) && (
                  <button type="button" onClick={() => run('retry', () => displayApi.retry(d._id), 'Retry started.')} disabled={Boolean(busy)} className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-navy-700 ring-1 ring-navy-200 hover:bg-navy-50">
                    <RotateCcw className="h-3 w-3" aria-hidden /> Retry
                  </button>
                )}
              </div>
            </li>
          ))}
        </ul>
      </Card>

      <div className="grid gap-4 md:grid-cols-2">
        <Card title="Location">
          <dl className="divide-y divide-slate-100">
            <Row label="Campus">{s.campus?.name}</Row>
            <Row label="Building">{s.building}</Row>
            <Row label="Location">{s.location}</Row>
            <Row label="Departments">{s.departments?.map((d) => d.code).join(', ')}</Row>
          </dl>
        </Card>

        <Card title="Connectivity">
          {status.error && <ErrorState error={status.error} onRetry={status.reload} />}
          <dl className="divide-y divide-slate-100">
            <Row label="Integration mode">{humanize(s.integrationMode)}</Row>
            <Row label="Last heartbeat">{st?.lastHeartbeatAt ? `${timeAgo(st.lastHeartbeatAt)} (${formatDateTime(st.lastHeartbeatAt, tz)})` : 'Never'}</Row>
            <Row label="Last disconnect">{st?.lastDisconnectAt ? formatDateTime(st.lastDisconnectAt, tz) : '—'}</Row>
            {s.integrationMode === 'simulated' && <Row label="Open display pages">{String(st?.liveReceivers ?? 0)}</Row>}
            <Row label="Last content update">{formatDateTime(st?.lastContentUpdateAt, tz)}</Row>
            <Row label="Last confirmed delivery">{formatDateTime(st?.lastSuccessfulDeliveryAt, tz)}</Row>
            <Row label="Gateway">{st?.gateway ? `${st.gateway.name} (${st.gateway.isSimulated ? 'simulated' : st.gateway.status})` : 'None'}</Row>
            <Row label="Display confirmation">{st?.displayConfirmationSupported ? 'Supported' : 'Not supported'}</Row>
          </dl>
        </Card>

        <Card title="Panel">
          <dl className="divide-y divide-slate-100">
            <Row label="Resolution">{s.dimensions && `${s.dimensions.widthPx} × ${s.dimensions.heightPx} px`}</Row>
            <Row label="Pixel pitch">{s.dimensions?.pixelPitchMm ? `${s.dimensions.pixelPitchMm} mm` : null}</Row>
            <Row label="Orientation">{humanize(s.orientation)}</Row>
            <Row label="Capabilities">
              {Object.entries(s.capabilities || {})
                .filter(([, v]) => v)
                .map(([k]) => humanize(k))
                .join(', ')}
            </Row>
          </dl>
        </Card>

        <Card title="Controller">
          <dl className="divide-y divide-slate-100">
            <Row label="Brand">{humanize(s.controller?.brand)}</Row>
            <Row label="Model">{s.controller?.model}</Row>
            <Row label="Protocol">{humanize(s.controller?.protocol)}</Row>
            <Row label="Connection">{labelOf(CONNECTION_TYPES, s.controller?.connectionType)}</Row>
            <Row label="Notes">{s.controller?.notes}</Row>
          </dl>
        </Card>
      </div>

      {canManage && (
        <Card title="Display page access">
          <div className="space-y-2 text-sm text-slate-600">
            <p>
              {s.hasDisplayKey
                ? 'This display page needs a key. Pages opened without it are refused.'
                : 'Anyone with the link can open this display page (it only shows approved, published content).'}
            </p>
            <div className="flex flex-wrap gap-2">
              <Button variant="secondary" onClick={issueKey} loading={busy === 'key'} disabled={Boolean(busy)}>
                <KeyRound className="h-4 w-4" aria-hidden /> {s.hasDisplayKey ? 'Replace key' : 'Require a key'}
              </Button>
              {s.hasDisplayKey && (
                <Button variant="ghost" onClick={() => run('unkey', () => screensApi.removeDisplayKey(id), 'Key removed.')} disabled={Boolean(busy)}>
                  Remove key
                </Button>
              )}
            </div>
          </div>
        </Card>
      )}

      <Dialog open={Boolean(newKey)} title="Display key created" onClose={() => setNewKey(null)} footer={<Button onClick={() => setNewKey(null)}>Done</Button>}>
        <div className="space-y-3 text-sm">
          <p className="font-medium text-amber-800">Copy this link now — the key is not shown again. Display pages already open were disconnected and must use the new link.</p>
          <code className="block break-all rounded-lg bg-slate-100 p-3 text-xs">{`${fullDisplayUrl}?key=${newKey}`}</code>
          <Button variant="secondary" onClick={() => copy(`${fullDisplayUrl}?key=${newKey}`)}>
            <Copy className="h-4 w-4" aria-hidden /> Copy link
          </Button>
        </div>
      </Dialog>

      <Dialog
        open={Boolean(confirmRemove)}
        title="Remove from this screen?"
        onClose={() => setConfirmRemove(null)}
        footer={
          <>
            <Button variant="secondary" onClick={() => setConfirmRemove(null)}>Cancel</Button>
            <Button
              variant="danger"
              loading={busy === 'remove'}
              onClick={async () => {
                await run('remove', () => displayApi.removeContent(confirmRemove.id), 'Removed from the screen.');
                setConfirmRemove(null);
              }}
            >
              Remove
            </Button>
          </>
        }
      >
        <p className="text-sm text-slate-600">
          “{confirmRemove?.title}” stops showing on {s.name}. The announcement itself and its history are kept.
        </p>
      </Dialog>
    </div>
  );
}

function BackLink() {
  return (
    <Link to="/screens" className="inline-flex items-center gap-1 text-sm font-medium text-navy-700 hover:underline">
      <ArrowLeft className="h-4 w-4" aria-hidden /> All screens
    </Link>
  );
}
```

### `frontend/src/pages/screens/ScreenFormPage.jsx`

**Purpose:** NEW. Screen Registration / edit.

```jsx
import { ArrowLeft, Info, Save } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { gatewaysApi, referenceApi, screensApi } from '../../api/endpoints.js';
import { Card } from '../../components/ui/Card.jsx';
import { Button, Field, Notice, SelectInput, TextInput, fieldErrors } from '../../components/ui/Form.jsx';
import { ErrorState, LoadingState } from '../../components/ui/States.jsx';
import { useToast } from '../../components/ui/ToastContext.js';
import { CONNECTION_TYPES, CONTROLLER_BRANDS, CONTROLLER_PROTOCOLS, DISPLAY_STATUSES, SCREEN_TYPES } from '../../display/displayMeta.js';
import { useApi } from '../../hooks/useApi.js';
import { humanize } from '../../utils/format.js';

/**
 * SCREEN REGISTRATION  —  /screens/new  and  /screens/:id/edit   (Super Admin: screens:manage)
 * Records what is known about a physical or simulated screen. Registering a HARDWARE screen
 * only stores its details; nothing is sent to it, and it shows as "unknown" until its gateway
 * reports in. Controller brand/model are informational until a verified adapter exists.
 */
const EMPTY = {
  name: '',
  code: '',
  slug: '',
  screenType: 'indoor_led',
  orientation: 'landscape',
  displayStatus: 'active',
  integrationMode: 'simulated',
  campus: '',
  building: '',
  location: '',
  departments: [],
  widthPx: 384,
  heightPx: 96,
  pixelPitchMm: '',
  brand: 'simulated',
  model: '',
  protocol: 'simulated',
  connectionType: 'simulated',
  controllerNotes: '',
  gateway: '',
  capText: true,
  capScrolling: true,
  capImage: true,
  capVideo: true,
  capConfirm: true,
  notes: '',
};

function fromScreen(s) {
  return {
    ...EMPTY,
    name: s.name,
    code: s.code,
    slug: s.slug || '',
    screenType: s.screenType || 'indoor_led',
    orientation: s.orientation || 'landscape',
    displayStatus: s.displayStatus || 'active',
    integrationMode: s.integrationMode,
    campus: s.campus?._id || s.campus || '',
    building: s.building || '',
    location: s.location || '',
    departments: (s.departments || []).map((d) => d._id || d),
    widthPx: s.dimensions?.widthPx ?? 384,
    heightPx: s.dimensions?.heightPx ?? 96,
    pixelPitchMm: s.dimensions?.pixelPitchMm ?? '',
    brand: s.controller?.brand || 'unknown',
    model: s.controller?.model || '',
    protocol: s.controller?.protocol || 'unknown',
    connectionType: s.controller?.connectionType || (s.integrationMode === 'simulated' ? 'simulated' : 'other'),
    controllerNotes: s.controller?.notes || '',
    gateway: s.gateway?._id || s.gateway || '',
    capText: s.capabilities?.text ?? true,
    capScrolling: s.capabilities?.scrolling ?? true,
    capImage: s.capabilities?.image ?? false,
    capVideo: s.capabilities?.video ?? false,
    capConfirm: s.capabilities?.displayConfirmation ?? false,
    notes: s.notes || '',
  };
}

function toBody(f) {
  const sim = f.integrationMode === 'simulated';
  return {
    name: f.name.trim(),
    code: f.code.trim().toUpperCase(),
    ...(f.slug.trim() ? { slug: f.slug.trim().toLowerCase() } : {}),
    screenType: f.screenType,
    orientation: f.orientation,
    displayStatus: f.displayStatus,
    integrationMode: f.integrationMode,
    ...(f.campus ? { campus: f.campus } : {}),
    building: f.building.trim(),
    location: f.location.trim(),
    departments: f.departments,
    dimensions: { widthPx: Number(f.widthPx), heightPx: Number(f.heightPx), pixelPitchMm: f.pixelPitchMm === '' ? null : Number(f.pixelPitchMm) },
    controller: sim
      ? { brand: 'simulated', protocol: 'simulated', connectionType: 'simulated', model: f.model.trim(), notes: f.controllerNotes }
      : { brand: f.brand, protocol: f.protocol, connectionType: f.connectionType, model: f.model.trim(), notes: f.controllerNotes },
    gateway: f.gateway || null,
    capabilities: { text: f.capText, scrolling: f.capScrolling, image: f.capImage, video: f.capVideo, displayConfirmation: f.capConfirm },
    notes: f.notes,
  };
}

function validate(f) {
  const e = {};
  if (f.name.trim().length < 2) e.name = 'Name must be at least 2 characters';
  if (!/^[A-Za-z0-9_-]{2,30}$/.test(f.code.trim())) e.code = '2–30 letters, digits, "-" or "_"';
  if (f.slug && !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(f.slug.trim().toLowerCase())) e.slug = 'Lowercase letters, digits and single hyphens';
  for (const k of ['widthPx', 'heightPx']) {
    const n = Number(f[k]);
    if (!Number.isInteger(n) || n < 8 || n > 16384) e[k] = '8–16384 px';
  }
  if (f.pixelPitchMm !== '' && !(Number(f.pixelPitchMm) >= 0.5 && Number(f.pixelPitchMm) <= 50)) e.pixelPitchMm = '0.5–50 mm';
  if (f.integrationMode === 'hardware') {
    if (['simulated'].includes(f.brand)) e.brand = 'Choose the real brand, or "unknown"';
    if (f.protocol === 'simulated') e.protocol = 'Choose the real protocol, or "unknown"';
    if (f.connectionType === 'simulated') e.connectionType = 'Choose how the controller is connected';
  }
  return e;
}

const FIELD_MAP = { 'dimensions.widthPx': 'widthPx', 'dimensions.heightPx': 'heightPx', 'dimensions.pixelPitchMm': 'pixelPitchMm', 'controller.brand': 'brand', 'controller.protocol': 'protocol', 'controller.connectionType': 'connectionType' };

export default function ScreenFormPage() {
  const { id } = useParams();
  const isEdit = Boolean(id);
  const navigate = useNavigate();
  const toast = useToast();
  const campuses = useApi((opts) => referenceApi.campuses(opts), []);
  const departments = useApi((opts) => referenceApi.departments(opts), []);
  const gateways = useApi((opts) => gatewaysApi.list(opts), []);
  const existing = useApi((opts) => (isEdit ? screensApi.get(id, opts) : Promise.resolve({ data: null })), [id]);

  const [form, setForm] = useState(null);
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (form) return;
    if (isEdit && existing.data) setForm(fromScreen(existing.data));
    if (!isEdit) setForm(EMPTY);
  }, [isEdit, existing.data, form]);

  if (existing.loading && isEdit) return <LoadingState label="Loading screen…" />;
  if (existing.error) return <ErrorState error={existing.error} onRetry={existing.reload} />;
  if (!form) return <LoadingState />;

  const update = (patch) => {
    setForm((f) => ({ ...f, ...patch }));
    setErrors((er) => ({ ...er, ...Object.fromEntries(Object.keys(patch).map((k) => [k, undefined])) }));
  };
  const set = (key) => (e) => update({ [key]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });

  const setMode = (mode) => {
    if (mode === 'simulated') update({ integrationMode: mode, brand: 'simulated', protocol: 'simulated', connectionType: 'simulated', gateway: '' });
    else update({ integrationMode: mode, brand: 'unknown', protocol: 'unknown', connectionType: 'other', gateway: '', capConfirm: false });
  };

  const gwOptions = (gateways.data || []).filter((g) => (form.integrationMode === 'simulated' ? g.isSimulated : !g.isSimulated));

  const onSubmit = async (e) => {
    e.preventDefault();
    setFormError('');
    const errs = validate(form);
    setErrors(errs);
    if (Object.keys(errs).length) return setFormError('Please correct the highlighted fields.');
    setBusy(true);
    try {
      const body = toBody(form);
      const { data } = isEdit ? await screensApi.update(id, body) : await screensApi.create(body);
      toast.success(isEdit ? 'Screen updated.' : 'Screen registered.');
      navigate(`/screens/${data._id}`, { replace: true });
    } catch (err) {
      const fe = {};
      for (const [k, v] of Object.entries(fieldErrors(err))) fe[FIELD_MAP[k] || k] = v;
      setErrors(fe);
      setFormError(err.code === 'DUPLICATE' || err.status === 409 ? `${err.message} — the screen ID and display URL must be unique.` : err.message);
    } finally {
      setBusy(false);
    }
  };

  const err = (k) => errors[k];
  const hw = form.integrationMode === 'hardware';

  return (
    <div className="space-y-4 pb-20 md:pb-0">
      <Link to={isEdit ? `/screens/${id}` : '/screens'} className="inline-flex items-center gap-1 text-sm font-medium text-navy-700 hover:underline">
        <ArrowLeft className="h-4 w-4" aria-hidden /> {isEdit ? 'Back to screen' : 'All screens'}
      </Link>
      <h1 className="text-xl font-bold text-slate-900 sm:text-2xl">{isEdit ? `Edit ${existing.data?.name}` : 'Register a screen'}</h1>
      <Notice type="error" onClose={formError ? () => setFormError('') : undefined}>{formError}</Notice>

      <form onSubmit={onSubmit} noValidate className="grid gap-4 lg:grid-cols-2">
        <Card title="Identity">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <Field label="Screen name" error={err('name')}>
                <TextInput value={form.name} onChange={set('name')} maxLength={100} error={err('name')} placeholder="Main Gate LED Wall" />
              </Field>
            </div>
            <Field label="Screen ID" error={err('code')} hint="e.g. MAIN-GATE-01">
              <TextInput value={form.code} onChange={set('code')} maxLength={30} error={err('code')} />
            </Field>
            <Field label="Display URL name" error={err('slug')} hint={`/display/${form.slug || form.code.toLowerCase().replace(/[^a-z0-9]+/g, '-') || '…'}`}>
              <TextInput value={form.slug} onChange={set('slug')} maxLength={60} error={err('slug')} placeholder="main-gate" />
            </Field>
            <Field label="Screen type">
              <SelectInput value={form.screenType} onChange={set('screenType')}>
                {SCREEN_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
              </SelectInput>
            </Field>
            <Field label="Display status" hint="Maintenance/disabled screens cannot receive new content">
              <SelectInput value={form.displayStatus} onChange={set('displayStatus')}>
                {DISPLAY_STATUSES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
              </SelectInput>
            </Field>
          </div>
        </Card>

        <Card title="Location">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Campus" hint="Default: first campus">
              <SelectInput value={form.campus} onChange={set('campus')}>
                <option value="">Default campus</option>
                {(campuses.data || []).map((c) => <option key={c._id} value={c._id}>{c.name}</option>)}
              </SelectInput>
            </Field>
            <Field label="Building">
              <TextInput value={form.building} onChange={set('building')} maxLength={100} />
            </Field>
            <div className="sm:col-span-2">
              <Field label="Location on campus">
                <TextInput value={form.location} onChange={set('location')} maxLength={200} placeholder="Above the main entrance" />
              </Field>
            </div>
            <div className="sm:col-span-2">
              <Field label="Departments (staff of these departments may target it)">
                <div className="flex flex-wrap gap-2">
                  {(departments.data || []).map((d) => (
                    <label key={d._id} className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-sm ring-1 ring-slate-200 has-[:checked]:bg-navy-50 has-[:checked]:ring-navy-300">
                      <input type="checkbox" checked={form.departments.includes(d._id)} onChange={() => update({ departments: form.departments.includes(d._id) ? form.departments.filter((x) => x !== d._id) : [...form.departments, d._id] })} />
                      {d.code}
                    </label>
                  ))}
                  {departments.data?.length === 0 && <span className="text-xs text-slate-400">No departments yet.</span>}
                </div>
              </Field>
            </div>
          </div>
        </Card>

        <Card title="Panel">
          <div className="grid gap-3 sm:grid-cols-3">
            <Field label="Width (px)" error={err('widthPx')}>
              <TextInput type="number" value={form.widthPx} onChange={set('widthPx')} error={err('widthPx')} />
            </Field>
            <Field label="Height (px)" error={err('heightPx')}>
              <TextInput type="number" value={form.heightPx} onChange={set('heightPx')} error={err('heightPx')} />
            </Field>
            <Field label="Pixel pitch (mm)" error={err('pixelPitchMm')}>
              <TextInput type="number" step="0.1" value={form.pixelPitchMm} onChange={set('pixelPitchMm')} error={err('pixelPitchMm')} placeholder="e.g. 10" />
            </Field>
            <Field label="Orientation">
              <SelectInput value={form.orientation} onChange={set('orientation')}>
                <option value="landscape">Landscape</option>
                <option value="portrait">Portrait</option>
              </SelectInput>
            </Field>
            <div className="text-xs text-slate-500 sm:col-span-2 sm:self-end">
              Resolution {form.widthPx}×{form.heightPx}
              {form.pixelPitchMm ? ` · approx. ${((form.widthPx * form.pixelPitchMm) / 1000).toFixed(2)} m × ${((form.heightPx * form.pixelPitchMm) / 1000).toFixed(2)} m` : ''}
            </div>
            <fieldset className="sm:col-span-3">
              <legend className="mb-1 text-sm font-medium text-slate-700">Can show</legend>
              <div className="flex flex-wrap gap-3 text-sm">
                {[['capText', 'Text'], ['capScrolling', 'Scrolling'], ['capImage', 'Images'], ['capVideo', 'Video'], ['capConfirm', 'Reports display confirmation']].map(([k, l]) => (
                  <label key={k} className="inline-flex items-center gap-1.5">
                    <input type="checkbox" checked={form[k]} onChange={set(k)} /> {l}
                  </label>
                ))}
              </div>
            </fieldset>
          </div>
        </Card>

        <Card title="Controller & connection">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <Field label="Integration">
                <div className="grid grid-cols-2 gap-1 rounded-lg bg-slate-100 p-1 text-sm font-medium" role="radiogroup">
                  {[['simulated', 'Simulated (browser display)'], ['hardware', 'Physical LED (via gateway)']].map(([v, l]) => (
                    <button key={v} type="button" role="radio" aria-checked={form.integrationMode === v} onClick={() => setMode(v)} className={`rounded-md px-2 py-1.5 ${form.integrationMode === v ? 'bg-white text-navy-900 shadow-sm' : 'text-slate-600'}`}>
                      {l}
                    </button>
                  ))}
                </div>
              </Field>
            </div>
            {hw && (
              <p className="flex items-start gap-2 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900 ring-1 ring-amber-200 sm:col-span-2">
                <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
                Recording the controller here does not connect to it. Content reaches a physical screen only through a gateway agent with a verified controller adapter (planned for a later phase). Until then deliveries report the real outcome, never "displayed".
              </p>
            )}
            {hw && (
              <>
                <Field label="Controller brand" error={err('brand')}>
                  <SelectInput value={form.brand} onChange={set('brand')} error={err('brand')}>
                    {CONTROLLER_BRANDS.filter((b) => b !== 'simulated').map((b) => <option key={b} value={b}>{humanize(b)}</option>)}
                  </SelectInput>
                </Field>
                <Field label="Controller model">
                  <TextInput value={form.model} onChange={set('model')} maxLength={100} placeholder="As printed on the controller" />
                </Field>
                <Field label="Protocol" error={err('protocol')}>
                  <SelectInput value={form.protocol} onChange={set('protocol')} error={err('protocol')}>
                    {CONTROLLER_PROTOCOLS.filter((b) => b !== 'simulated').map((b) => <option key={b} value={b}>{humanize(b)}</option>)}
                  </SelectInput>
                </Field>
                <Field label="Connection type" error={err('connectionType')}>
                  <SelectInput value={form.connectionType} onChange={set('connectionType')} error={err('connectionType')}>
                    {CONNECTION_TYPES.filter((c) => c.value !== 'simulated').map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
                  </SelectInput>
                </Field>
              </>
            )}
            <div className="sm:col-span-2">
              <Field label="Gateway" hint={hw ? 'The on-site agent that will talk to this controller' : 'Simulated screens use the built-in simulated gateway'}>
                <SelectInput value={form.gateway} onChange={set('gateway')}>
                  <option value="">{hw ? 'Not assigned yet' : 'Default simulated gateway'}</option>
                  {gwOptions.map((g) => <option key={g._id} value={g._id}>{g.name} ({g.isSimulated ? 'simulated' : g.status})</option>)}
                </SelectInput>
              </Field>
            </div>
            <div className="sm:col-span-2">
              <Field label="Controller notes">
                <textarea rows={2} maxLength={1000} value={form.controllerNotes} onChange={set('controllerNotes')} className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm" placeholder="Vendor contact, software used today, IP address (no passwords)" />
              </Field>
            </div>
          </div>
        </Card>

        <div className="flex justify-end gap-2 lg:col-span-2">
          <Link to={isEdit ? `/screens/${id}` : '/screens'} className="rounded-lg px-4 py-2.5 text-sm font-medium text-slate-600 hover:bg-slate-100">Cancel</Link>
          <Button type="submit" loading={busy}>
            <Save className="h-4 w-4" aria-hidden /> {isEdit ? 'Save changes' : 'Register screen'}
          </Button>
        </div>
      </form>
    </div>
  );
}
```

### `frontend/src/pages/screens/PreviewStudioPage.jsx`

**Purpose:** NEW. Display Preview Studio.

```jsx
import { ArrowLeft, Eye, ImagePlus, Loader2, Maximize2, Save, Send, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { announcementsApi, displayApi, mediaApi, screensApi } from '../../api/endpoints.js';
import { PERM } from '../../auth/permissions.js';
import { useAuth } from '../../auth/useAuth.js';
import DisplayEngine from '../../components/led/DisplayEngine.jsx';
import LedDisplay, { DEFAULT_SETTINGS } from '../../components/led/LedDisplay.jsx';
import { Card } from '../../components/ui/Card.jsx';
import { Button, Field, Notice, SelectInput, TextInput, fieldErrors } from '../../components/ui/Form.jsx';
import { ErrorState, LoadingState } from '../../components/ui/States.jsx';
import { useToast } from '../../components/ui/ToastContext.js';
import { ANIMATION_OPTIONS, FONT_OPTIONS, TEMPLATE_OPTIONS, TEMPLATE_PRESETS, TRANSITION_OPTIONS } from '../../display/displayMeta.js';
import { useApi } from '../../hooks/useApi.js';
import { absoluteMediaUrl } from '../../realtime/socketUrl.js';
import { CATEGORIES, PRIORITIES } from '../../utils/announcementMeta.js';
import { COLLEGE_TZ, collegeInputFromNow, isBefore, toCollegeInput } from '../../utils/datetime.js';

/**
 * DISPLAY PREVIEW STUDIO  —  /studio  (new)  and  /studio?id=<announcementId>  (edit a draft)
 * Compose LED content with every display option, preview it on the real dimensions of the
 * selected screens, then save as draft or submit for the Principal's approval.
 * Nothing here is sent to any screen: publishing happens only after approval, by an operator.
 */
const HEX = /^#(?:[0-9a-fA-F]{3}){1,2}$/;
const PRESET_SIZES = [
  { _id: 'p1', name: 'Gate banner 384×96', dimensions: { widthPx: 384, heightPx: 96 } },
  { _id: 'p2', name: 'Lobby panel 256×128', dimensions: { widthPx: 256, heightPx: 128 } },
  { _id: 'p3', name: 'Full HD 1920×1080', dimensions: { widthPx: 1920, heightPx: 1080 } },
  { _id: 'p4', name: 'Portrait kiosk 1080×1920', dimensions: { widthPx: 1080, heightPx: 1920 } },
];
const MAX_MB = { image: 10, video: 50 };
const ACCEPT = { image: 'image/png,image/jpeg,image/webp,image/gif', video: 'video/mp4,video/webm' };

const EMPTY = {
  title: '',
  description: '',
  category: 'general',
  priority: 'normal',
  contentType: 'scrolling_text',
  text: '',
  media: null, // { _id, url, kind, originalName }
  template: 'none',
  targetScreens: [],
  startAt: '',
  endAt: '',
  ...DEFAULT_SETTINGS,
};

function fromAnnouncement(a) {
  const d = a.displaySettings || {};
  const mediaId = a.content?.media?._id ?? a.content?.media ?? null;
  return {
    ...EMPTY,
    title: a.title,
    description: a.description || '',
    category: a.category,
    priority: a.priority === 'emergency' ? 'high' : a.priority,
    contentType: a.contentType || 'scrolling_text',
    text: a.content?.text || '',
    media: mediaId ? { _id: String(mediaId), url: a.content?.mediaUrl || null, kind: a.contentType, originalName: a.content?.media?.originalName || 'Uploaded file' } : null,
    template: a.template || 'none',
    targetScreens: (a.targetScreens || []).map((s) => s._id || s),
    startAt: toCollegeInput(a.startAt, a.timezone || COLLEGE_TZ),
    endAt: toCollegeInput(a.endAt, a.timezone || COLLEGE_TZ),
    ...Object.fromEntries(Object.keys(DEFAULT_SETTINGS).map((k) => [k, d[k] ?? DEFAULT_SETTINGS[k]])),
  };
}

const isMedia = (t) => t === 'image' || t === 'video';

function settingsOf(f) {
  return {
    textColor: f.textColor,
    backgroundColor: f.backgroundColor,
    fontSizePx: Number(f.fontSizePx),
    fontWeight: f.fontWeight,
    fontFamily: f.fontFamily,
    animation: f.contentType === 'scrolling_text' ? (f.animation === 'scroll_right' ? 'scroll_right' : 'scroll_left') : ['fade', 'blink'].includes(f.animation) ? f.animation : 'none',
    scrollSpeed: Number(f.scrollSpeed),
    durationSeconds: Number(f.durationSeconds),
    textAlign: f.textAlign,
    transition: f.transition,
    showLogo: Boolean(f.showLogo),
    logoPosition: f.logoPosition,
    mediaFit: f.mediaFit,
  };
}

function toBody(f) {
  return {
    title: f.title.trim(),
    description: f.description.trim(),
    category: f.category,
    ...(f.category === 'emergency' ? {} : { priority: f.priority }),
    contentType: f.contentType,
    content: { text: f.text.trim(), media: isMedia(f.contentType) ? f.media?._id || null : null },
    template: f.template,
    targetScreens: f.targetScreens,
    startAt: f.startAt || null,
    endAt: f.endAt || null,
    displaySettings: settingsOf(f),
  };
}

function validate(f, { forSubmit }) {
  const e = {};
  if (f.title.trim().length < 3) e.title = 'Title must be at least 3 characters';
  if (f.title.trim().length > 150) e.title = 'Title must be at most 150 characters';
  if (!isMedia(f.contentType) && !f.text.trim()) e.text = 'Message is required';
  if (f.text.length > 1000) e.text = 'At most 1000 characters';
  if (isMedia(f.contentType) && !f.media) e.media = `Upload a ${f.contentType} first`;
  if (!HEX.test(f.textColor)) e.textColor = 'Invalid colour';
  if (!HEX.test(f.backgroundColor)) e.backgroundColor = 'Invalid colour';
  if (!isMedia(f.contentType) && HEX.test(f.textColor) && f.textColor.toLowerCase() === f.backgroundColor.toLowerCase()) e.textColor = 'Text and background colours are identical';
  const fs = Number(f.fontSizePx);
  if (!Number.isInteger(fs) || fs < 8 || fs > 400) e.fontSizePx = 'Font size must be 8–400 px';
  const dur = Number(f.durationSeconds);
  if (!Number.isInteger(dur) || dur < 3 || dur > 3600) e.durationSeconds = 'Duration must be 3–3600 seconds';
  if (f.startAt && f.endAt && !isBefore(f.startAt, f.endAt)) e.endAt = 'End must be after start';
  if (forSubmit) {
    if (!f.targetScreens.length) e.targetScreens = 'Choose at least one screen';
    if (!f.startAt) e.startAt = 'Start is required to submit';
    if (!f.endAt) e.endAt = e.endAt || 'End is required to submit';
  }
  return e;
}

const FIELD_MAP = { 'content.text': 'text', 'content.media': 'media' };
function mapServerErrors(err) {
  const out = {};
  for (const [k, v] of Object.entries(fieldErrors(err))) out[FIELD_MAP[k] || k.split('.').pop()] = v;
  return out;
}

function Color({ label, value, onChange, error }) {
  return (
    <Field label={label} error={error}>
      <div className="flex items-center gap-2">
        <input type="color" aria-label={`${label} picker`} className="h-9 w-12 shrink-0 rounded-lg border border-slate-200" value={HEX.test(value) && value.length === 7 ? value : '#000000'} onChange={onChange} />
        <TextInput value={value} onChange={onChange} maxLength={7} error={error} aria-label={label} />
      </div>
    </Field>
  );
}

export default function PreviewStudioPage() {
  const [params] = useSearchParams();
  const editId = params.get('id');
  const navigate = useNavigate();
  const toast = useToast();
  const { can } = useAuth();
  const canNormal = can(PERM.ANN_CREATE);
  const canEmergency = can(PERM.EMERGENCY_CREATE);
  const categories = CATEGORIES.filter((c) => (c.value === 'emergency' ? canEmergency : canNormal));

  const screens = useApi((opts) => screensApi.list({ assignable: 'true', limit: 100 }, opts), []);
  const branding = useApi((opts) => displayApi.branding(opts), []);
  const existing = useApi((opts) => (editId ? announcementsApi.get(editId, opts) : Promise.resolve({ data: null })), [editId]);

  const [form, setForm] = useState(null);
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState('');
  const [upload, setUpload] = useState(null); // { progress, name } while uploading
  const [previewOn, setPreviewOn] = useState(null); // screen/preset used for preview
  const [fullPreview, setFullPreview] = useState(false);

  useEffect(() => {
    if (form) return;
    if (editId && existing.data) setForm(fromAnnouncement(existing.data));
    if (!editId) setForm({ ...EMPTY, category: canNormal ? 'general' : 'emergency', template: canNormal ? 'none' : 'emergency_alert', startAt: collegeInputFromNow(1), endAt: collegeInputFromNow(25) });
  }, [editId, existing.data, form, canNormal]);

  const update = (patch) => {
    setForm((f) => ({ ...f, ...patch }));
    setErrors((er) => ({ ...er, ...Object.fromEntries(Object.keys(patch).map((k) => [k, undefined])) }));
  };
  const set = (key) => (e) => {
    const t = e.target;
    update({ [key]: t.type === 'checkbox' ? t.checked : t.type === 'range' || t.type === 'number' ? Number(t.value) : t.value });
  };

  const applyTemplate = (value) => {
    const p = TEMPLATE_PRESETS[value] || {};
    update({ template: value, ...(p.textColor ? { textColor: p.textColor, backgroundColor: p.backgroundColor, fontFamily: p.fontFamily } : {}) });
  };

  const selectedScreens = useMemo(() => (screens.data || []).filter((s) => form?.targetScreens.includes(s._id)), [screens.data, form?.targetScreens]);
  const previewTargets = selectedScreens.length ? selectedScreens : PRESET_SIZES;
  const target = previewTargets.find((t) => t._id === previewOn) || previewTargets[0];

  const previewItem = useMemo(() => {
    if (!form) return null;
    return {
      id: 'preview',
      title: form.title || 'Preview',
      contentType: form.contentType,
      text: form.text || (isMedia(form.contentType) ? '' : 'Your message appears here'),
      media: form.media?.url ? { url: absoluteMediaUrl(form.media.url), kind: form.contentType } : null,
      template: form.template,
      isEmergency: form.category === 'emergency',
      displaySettings: settingsOf(form),
    };
  }, [form]);

  if (existing.loading && editId) return <LoadingState label="Loading announcement…" />;
  if (existing.error) return <ErrorState error={existing.error} onRetry={existing.reload} />;
  if (editId && existing.data && !existing.data.actions?.canEdit) {
    return (
      <div className="space-y-4">
        <Notice type="error">This announcement is {existing.data.status} and can no longer be edited.</Notice>
        <Link to={`/announcements/${editId}`} className="text-sm font-medium text-navy-700 hover:underline">Back to announcement</Link>
      </div>
    );
  }
  if (!form) return <LoadingState />;

  const onFile = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const kind = form.contentType;
    // Quick client checks for a friendly message; the SERVER validates the real file bytes.
    const okType = kind === 'image' ? /^image\/(png|jpeg|webp|gif)$/.test(file.type) : /^video\/(mp4|webm)$/.test(file.type);
    if (!okType) return setErrors((er) => ({ ...er, media: kind === 'image' ? 'Choose a PNG, JPEG, WebP or GIF image.' : 'Choose an MP4 or WebM video.' }));
    if (file.size > MAX_MB[kind] * 1024 * 1024) return setErrors((er) => ({ ...er, media: `File is larger than ${MAX_MB[kind]} MB.` }));
    setUpload({ progress: 0, name: file.name });
    try {
      const { data } = await mediaApi.upload(file, { onProgress: (p) => setUpload({ progress: p, name: file.name }) });
      if (data.kind !== kind) throw { message: `The file is a ${data.kind}, but the content type is ${kind}.` };
      update({ media: { _id: data._id, url: data.url, kind: data.kind, originalName: data.originalName } });
      toast.success('File uploaded and verified.');
    } catch (err) {
      setErrors((er) => ({ ...er, media: err.message || 'Upload failed' }));
    } finally {
      setUpload(null);
    }
  };

  const save = async (andSubmit) => {
    setFormError('');
    const errs = validate(form, { forSubmit: andSubmit });
    setErrors(errs);
    if (Object.keys(errs).length) return setFormError('Please correct the highlighted fields.');
    setBusy(andSubmit ? 'submit' : 'save');
    let saved = null;
    try {
      const body = toBody(form);
      saved = editId ? (await announcementsApi.update(editId, body)).data : (await announcementsApi.create(body)).data;
      if (andSubmit) {
        await announcementsApi.submit(saved._id);
        toast.success('Submitted for approval.');
      } else toast.success(editId ? 'Changes saved.' : 'Draft saved.');
      navigate(`/announcements/${saved._id}`, { replace: true });
    } catch (err) {
      setErrors(mapServerErrors(err));
      if (saved && andSubmit) {
        toast.error('Draft saved, but it could not be submitted yet.');
        if (!editId) navigate(`/studio?id=${saved._id}`, { replace: true });
      }
      setFormError(err.message || 'Something went wrong');
    } finally {
      setBusy('');
    }
  };

  const err = (k) => errors[k];
  const text = !isMedia(form.contentType);
  const animOpts = ANIMATION_OPTIONS[form.contentType] || [];
  const logoAvailable = Boolean(branding.data?.logoUrl);

  return (
    <div className="space-y-4 pb-20 md:pb-0">
      <Link to="/announcements" className="inline-flex items-center gap-1 text-sm font-medium text-navy-700 hover:underline">
        <ArrowLeft className="h-4 w-4" aria-hidden /> Announcements
      </Link>
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h1 className="text-xl font-bold text-slate-900 sm:text-2xl">Display Preview Studio</h1>
          <p className="text-sm text-slate-500">Design LED content and preview it on the selected screens. Publishing needs approval.</p>
        </div>
        <span className="rounded bg-violet-600 px-2 py-0.5 text-[11px] font-bold uppercase tracking-wider text-white">Simulated preview</span>
      </div>

      <Notice type="error" onClose={formError ? () => setFormError('') : undefined}>{formError}</Notice>

      <form onSubmit={(e) => { e.preventDefault(); save(false); }} noValidate className="grid gap-4 xl:grid-cols-5">
        {/* -------- preview (sticky on large screens) -------- */}
        <div className="space-y-3 xl:order-2 xl:col-span-3">
          <Card
            title="Preview"
            action={
              <div className="flex items-center gap-2">
                <select value={target._id} onChange={(e) => setPreviewOn(e.target.value)} className="rounded-md border border-slate-200 bg-white px-2 py-1 text-xs" aria-label="Preview on">
                  {previewTargets.map((t) => (
                    <option key={t._id} value={t._id}>{t.name} ({t.dimensions?.widthPx}×{t.dimensions?.heightPx})</option>
                  ))}
                </select>
                <button type="button" onClick={() => setFullPreview(true)} className="inline-flex items-center gap-1 rounded-md bg-navy-900 px-2 py-1 text-xs font-medium text-white">
                  <Eye className="h-3.5 w-3.5" aria-hidden /> Preview mode
                </button>
              </div>
            }
          >
            <div className="flex justify-center rounded-xl bg-slate-900 p-3">
              <div className="w-full" style={{ maxWidth: target.dimensions.heightPx > target.dimensions.widthPx ? 260 : '100%' }}>
                <LedDisplay item={previewItem} dimensions={target.dimensions} logoUrl={absoluteMediaUrl(branding.data?.logoUrl)} />
              </div>
            </div>
            <p className="mt-2 text-xs text-slate-500">
              {target.dimensions.widthPx}×{target.dimensions.heightPx} px · aspect {(target.dimensions.widthPx / target.dimensions.heightPx).toFixed(2)}:1 · browser simulation, not a physical screen.
            </p>
            {Number(form.fontSizePx) > target.dimensions.heightPx && text && (
              <p className="mt-1 text-xs font-medium text-amber-700">Font is taller than this panel ({target.dimensions.heightPx}px) and will be scaled down.</p>
            )}
          </Card>

          <Card title="Screens">
            {screens.loading && <LoadingState label="Loading screens…" />}
            {screens.error && <ErrorState error={screens.error} onRetry={screens.reload} />}
            {screens.data && (
              <fieldset>
                <legend className="sr-only">Target screens</legend>
                <ul className="grid gap-2 sm:grid-cols-2">
                  {screens.data.map((s) => (
                    <li key={s._id}>
                      <label className="flex cursor-pointer items-center gap-2 rounded-lg px-3 py-2 text-sm ring-1 ring-slate-200 has-[:checked]:bg-navy-50 has-[:checked]:ring-navy-300">
                        <input
                          type="checkbox"
                          checked={form.targetScreens.includes(s._id)}
                          onChange={() => update({ targetScreens: form.targetScreens.includes(s._id) ? form.targetScreens.filter((x) => x !== s._id) : [...form.targetScreens, s._id] })}
                        />
                        <span className="min-w-0 flex-1 truncate">{s.name}</span>
                        <span className="text-xs text-slate-400">{s.dimensions?.widthPx}×{s.dimensions?.heightPx}</span>
                      </label>
                    </li>
                  ))}
                </ul>
                {err('targetScreens') && <p className="mt-2 text-xs font-medium text-red-600">{err('targetScreens')}</p>}
              </fieldset>
            )}
          </Card>
        </div>

        {/* -------- editor -------- */}
        <div className="space-y-4 xl:order-1 xl:col-span-2">
          <Card title="Content">
            <div className="space-y-3">
              <Field label="Title" htmlFor="st-title" error={err('title')}>
                <TextInput id="st-title" maxLength={150} value={form.title} onChange={set('title')} error={err('title')} placeholder="e.g. Placement drive — Infosys" />
              </Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Category" error={err('category')}>
                  <SelectInput value={form.category} onChange={(e) => { update({ category: e.target.value }); if (e.target.value === 'emergency') applyTemplate('emergency_alert'); }}>
                    {categories.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
                  </SelectInput>
                </Field>
                <Field label="Priority" error={err('priority')}>
                  <SelectInput value={form.category === 'emergency' ? 'emergency' : form.priority} onChange={set('priority')} disabled={form.category === 'emergency'}>
                    {form.category === 'emergency' ? <option value="emergency">Emergency</option> : PRIORITIES.filter((p) => p.value !== 'emergency').map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}
                  </SelectInput>
                </Field>
              </div>
              <Field label="Content type" error={err('contentType')}>
                <div className="grid grid-cols-4 gap-1 rounded-lg bg-slate-100 p-1 text-xs font-medium" role="radiogroup" aria-label="Content type">
                  {[['scrolling_text', 'Scrolling'], ['static_text', 'Static'], ['image', 'Image'], ['video', 'Video']].map(([v, l]) => (
                    <button
                      key={v}
                      type="button"
                      role="radio"
                      aria-checked={form.contentType === v}
                      onClick={() => update({ contentType: v, media: form.media?.kind === v ? form.media : null, animation: v === 'scrolling_text' ? 'scroll_left' : 'none' })}
                      className={`rounded-md px-2 py-1.5 ${form.contentType === v ? 'bg-white text-navy-900 shadow-sm' : 'text-slate-600'}`}
                    >
                      {l}
                    </button>
                  ))}
                </div>
              </Field>

              {isMedia(form.contentType) && (
                <Field label={form.contentType === 'image' ? 'Image (PNG, JPEG, WebP, GIF · max 10 MB)' : 'Video (MP4, WebM · max 50 MB)'} error={err('media')}>
                  {form.media ? (
                    <div className="flex items-center justify-between gap-2 rounded-lg bg-slate-50 px-3 py-2 text-sm ring-1 ring-slate-200">
                      <span className="truncate">{form.media.originalName}</span>
                      <button type="button" onClick={() => update({ media: null })} className="rounded p-1 text-slate-400 hover:text-red-600" aria-label="Remove file">
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                  ) : (
                    <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-dashed border-slate-300 px-3 py-3 text-sm text-slate-600 hover:bg-slate-50">
                      {upload ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <ImagePlus className="h-4 w-4" aria-hidden />}
                      {upload ? `Uploading ${upload.name}… ${upload.progress}%` : 'Choose a file to upload'}
                      <input type="file" className="sr-only" accept={ACCEPT[form.contentType]} onChange={onFile} disabled={Boolean(upload)} />
                    </label>
                  )}
                </Field>
              )}

              <Field label={text ? 'Message shown on the screen' : 'Caption (optional)'} htmlFor="st-text" error={err('text')} hint={`${form.text.length}/1000`}>
                <textarea id="st-text" rows={3} maxLength={1000} value={form.text} onChange={set('text')} className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-navy-500 focus:ring-2 focus:ring-navy-100" />
              </Field>
              <Field label="Notes for the approver (not displayed)" htmlFor="st-desc" error={err('description')}>
                <textarea id="st-desc" rows={2} maxLength={2000} value={form.description} onChange={set('description')} className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-navy-500 focus:ring-2 focus:ring-navy-100" />
              </Field>
            </div>
          </Card>

          <Card title="Look">
            <div className="grid grid-cols-2 gap-3">
              <div className="col-span-2">
                <Field label="Template">
                  <SelectInput value={form.template} onChange={(e) => applyTemplate(e.target.value)}>
                    {TEMPLATE_OPTIONS.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
                  </SelectInput>
                </Field>
              </div>
              <Color label="Text colour" value={form.textColor} onChange={set('textColor')} error={err('textColor')} />
              <Color label="Background" value={form.backgroundColor} onChange={set('backgroundColor')} error={err('backgroundColor')} />
              {text && (
                <>
                  <Field label="Font">
                    <SelectInput value={form.fontFamily} onChange={set('fontFamily')}>
                      {FONT_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                    </SelectInput>
                  </Field>
                  <Field label="Weight">
                    <SelectInput value={form.fontWeight} onChange={set('fontWeight')}>
                      <option value="normal">Normal</option>
                      <option value="bold">Bold</option>
                    </SelectInput>
                  </Field>
                  <div className="col-span-2">
                    <Field label={`Font size: ${form.fontSizePx}px`} error={err('fontSizePx')}>
                      <input type="range" min={8} max={400} value={form.fontSizePx} onChange={set('fontSizePx')} />
                    </Field>
                  </div>
                  {form.contentType === 'static_text' && (
                    <Field label="Alignment">
                      <SelectInput value={form.textAlign} onChange={set('textAlign')}>
                        <option value="left">Left</option>
                        <option value="center">Centre</option>
                        <option value="right">Right</option>
                      </SelectInput>
                    </Field>
                  )}
                  <Field label="Animation">
                    <SelectInput value={form.animation} onChange={set('animation')}>
                      {animOpts.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                    </SelectInput>
                  </Field>
                  {form.contentType === 'scrolling_text' && (
                    <div className="col-span-2">
                      <Field label={`Scroll speed: ${form.scrollSpeed}`}>
                        <input type="range" min={1} max={10} value={form.scrollSpeed} onChange={set('scrollSpeed')} />
                      </Field>
                    </div>
                  )}
                </>
              )}
              {isMedia(form.contentType) && (
                <Field label="Fit">
                  <SelectInput value={form.mediaFit} onChange={set('mediaFit')}>
                    <option value="contain">Fit inside (letterbox)</option>
                    <option value="cover">Fill (crop)</option>
                  </SelectInput>
                </Field>
              )}
              <Field label="Transition">
                <SelectInput value={form.transition} onChange={set('transition')}>
                  {TRANSITION_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                </SelectInput>
              </Field>
              <Field label="Display duration (s)" error={err('durationSeconds')}>
                <TextInput type="number" min={3} max={3600} value={form.durationSeconds} onChange={set('durationSeconds')} error={err('durationSeconds')} />
              </Field>
              <div className="col-span-2 flex flex-wrap items-center gap-3 text-sm">
                <label className="inline-flex items-center gap-2">
                  <input type="checkbox" checked={form.showLogo} onChange={set('showLogo')} disabled={!logoAvailable} />
                  Show college logo
                </label>
                {form.showLogo && (
                  <SelectInput value={form.logoPosition} onChange={set('logoPosition')} className="!w-auto">
                    <option value="left">Left</option>
                    <option value="right">Right</option>
                  </SelectInput>
                )}
                {!logoAvailable && <span className="text-xs text-slate-400">No logo uploaded yet (Screen Monitoring → Branding).</span>}
              </div>
            </div>
          </Card>

          <Card title="Schedule (college time)">
            <div className="grid grid-cols-2 gap-3">
              <Field label="Start" error={err('startAt')}>
                <TextInput type="datetime-local" value={form.startAt} onChange={set('startAt')} error={err('startAt')} />
              </Field>
              <Field label="End" error={err('endAt')}>
                <TextInput type="datetime-local" value={form.endAt} onChange={set('endAt')} error={err('endAt')} />
              </Field>
            </div>
          </Card>

          <div className="flex flex-wrap justify-end gap-2">
            <Button type="submit" variant="secondary" loading={busy === 'save'} disabled={Boolean(busy) || Boolean(upload)}>
              <Save className="h-4 w-4" aria-hidden /> Save draft
            </Button>
            {can(PERM.ANN_SUBMIT) || canEmergency ? (
              <Button type="button" onClick={() => save(true)} loading={busy === 'submit'} disabled={Boolean(busy) || Boolean(upload)}>
                <Send className="h-4 w-4" aria-hidden /> Submit for approval
              </Button>
            ) : null}
          </div>
        </div>
      </form>

      {fullPreview && (
        <div className="fixed inset-0 z-50 flex flex-col bg-black" role="dialog" aria-modal="true" aria-label="Preview mode">
          <div className="flex items-center justify-between gap-2 px-3 py-2 text-xs text-slate-300">
            <span className="rounded bg-violet-600 px-2 py-0.5 font-bold uppercase tracking-wider text-white">Preview mode · simulation</span>
            <span className="hidden sm:inline">{target.name} · {target.dimensions.widthPx}×{target.dimensions.heightPx}</span>
            <button type="button" onClick={() => setFullPreview(false)} className="inline-flex items-center gap-1 rounded bg-white/10 px-2 py-1 text-white">
              <X className="h-4 w-4" aria-hidden /> Close
            </button>
          </div>
          <div className="flex min-h-0 flex-1 items-center justify-center p-2">
            <div className="max-h-full max-w-full" style={{ aspectRatio: `${target.dimensions.widthPx} / ${target.dimensions.heightPx}`, width: target.dimensions.heightPx > target.dimensions.widthPx ? 'auto' : '100%', height: target.dimensions.heightPx > target.dimensions.widthPx ? '100%' : 'auto' }}>
              <DisplayEngine items={[previewItem]} dimensions={target.dimensions} logoUrl={absoluteMediaUrl(branding.data?.logoUrl)} />
            </div>
          </div>
          <p className="flex items-center justify-center gap-1 pb-3 text-[11px] text-slate-500"><Maximize2 className="h-3 w-3" aria-hidden /> What the live display page would show for this item.</p>
        </div>
      )}
    </div>
  );
}
```

### `frontend/src/pages/screens/ScreenControlPage.jsx`

**Purpose:** NEW. Multiple Screen Control with live delivery states.

```jsx
import { AlertTriangle, ArrowLeft, Info, RotateCcw, Send } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { announcementsApi, displayApi } from '../../api/endpoints.js';
import LedPreview from '../../components/announcements/LedPreview.jsx';
import { AnnouncementStatusBadge } from '../../components/announcements/AnnouncementBadges.jsx';
import DeliveryBadge from '../../components/led/DeliveryBadge.jsx';
import { Card } from '../../components/ui/Card.jsx';
import { Button, Notice } from '../../components/ui/Form.jsx';
import { EmptyState, ErrorState, LoadingState } from '../../components/ui/States.jsx';
import StatusBadge from '../../components/ui/StatusBadge.jsx';
import { useToast } from '../../components/ui/ToastContext.js';
import { useApi } from '../../hooks/useApi.js';
import { useLiveEvent } from '../../realtime/RealtimeContext.js';
import { formatWindow } from '../../utils/datetime.js';
import { humanize } from '../../utils/format.js';

/**
 * MULTIPLE SCREEN CONTROL  —  /screens/control?screens=id1,id2&announcement=id   (LED Operator)
 * 1. pick an APPROVED announcement  2. pick screens among the ones the Principal approved for it
 * 3. publish  4. watch each screen's delivery state change live (from acknowledgements).
 * "Published" here means the request was accepted; each row shows what each screen actually reported.
 */
const PUBLISHABLE = 'approved,scheduled,published';
const RETRYABLE = new Set(['failed', 'unknown']);

export default function ScreenControlPage() {
  const toast = useToast();
  const [params] = useSearchParams();
  const requested = useMemo(() => (params.get('screens') || '').split(',').filter(Boolean), [params]);
  const [annId, setAnnId] = useState(params.get('announcement') || '');
  const [selected, setSelected] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [deliveries, setDeliveries] = useState([]);

  const list = useApi((opts) => announcementsApi.list({ status: PUBLISHABLE, limit: 50, sort: 'start_asc' }, opts), []);
  const ann = useApi((opts) => (annId ? announcementsApi.get(annId, opts) : Promise.resolve({ data: null })), [annId]);

  const targets = useMemo(() => ann.data?.targetScreens || [], [ann.data]);
  const notAllowed = requested.filter((id) => targets.length && !targets.some((t) => t._id === id));

  // Pre-select screens requested from the dashboard that are approved targets (else all targets).
  useEffect(() => {
    if (!ann.data) return;
    const allowed = targets.filter((t) => t.displayStatus !== 'maintenance' && t.displayStatus !== 'disabled').map((t) => t._id);
    const pre = requested.length ? allowed.filter((id) => requested.includes(id)) : allowed;
    setSelected(pre);
    setDeliveries([]);
    setError('');
  }, [ann.data, targets, requested]);

  // Live delivery progress for the rows on this page.
  useLiveEvent('delivery:update', (dto) => {
    setDeliveries((rows) => rows.map((r) => (r._id === dto._id ? { ...r, ...dto } : r)));
  });

  const toggle = (id) => setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));

  const publish = async () => {
    setError('');
    setBusy(true);
    try {
      const { data } = await displayApi.publish(annId, selected);
      setDeliveries(data.deliveries || []);
      toast.success(`Sent to ${data.deliveries?.length || 0} screen(s). Watch the delivery states below.`);
      list.reload();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const retry = async (d) => {
    try {
      const { data } = await displayApi.retry(d._id);
      setDeliveries((rows) => rows.map((r) => (r._id === d._id ? data : r)));
    } catch (err) {
      toast.error(err.message);
    }
  };

  const a = ann.data;

  return (
    <div className="space-y-4 pb-20 md:pb-0">
      <Link to="/screens" className="inline-flex items-center gap-1 text-sm font-medium text-navy-700 hover:underline">
        <ArrowLeft className="h-4 w-4" aria-hidden /> LED screens
      </Link>
      <div>
        <h1 className="text-xl font-bold text-slate-900 sm:text-2xl">Multiple Screen Control</h1>
        <p className="text-sm text-slate-500">Publish an approved announcement to several screens at once</p>
      </div>

      <div className="grid gap-4 lg:grid-cols-5">
        <div className="space-y-4 lg:col-span-2">
          <Card title="1. Approved announcement">
            {list.loading && <LoadingState label="Loading approved announcements…" />}
            {list.error && <ErrorState error={list.error} onRetry={list.reload} />}
            {list.data?.length === 0 && <EmptyState title="Nothing approved yet" description="Announcements appear here after the Principal approves them." />}
            {list.data?.length > 0 && (
              <ul className="max-h-96 space-y-1.5 overflow-y-auto">
                {list.data.map((x) => (
                  <li key={x._id}>
                    <label className={`flex cursor-pointer items-start gap-2 rounded-lg px-3 py-2 text-sm ring-1 ${annId === x._id ? 'bg-navy-50 ring-navy-300' : 'ring-slate-200 hover:bg-slate-50'}`}>
                      <input type="radio" name="ann" className="mt-1" checked={annId === x._id} onChange={() => setAnnId(x._id)} />
                      <span className="min-w-0 flex-1">
                        <span className="flex flex-wrap items-center gap-1.5">
                          <span className="truncate font-medium text-slate-900">{x.title}</span>
                          <AnnouncementStatusBadge status={x.status} />
                          {x.isEmergency && <span className="rounded bg-red-600 px-1.5 text-[10px] font-bold uppercase text-white">Emergency</span>}
                        </span>
                        <span className="block text-xs text-slate-500">{humanize(x.contentType)} · {formatWindow(x.startAt, x.endAt)}</span>
                      </span>
                    </label>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>

        <div className="space-y-4 lg:col-span-3">
          {!annId && <EmptyState title="Choose an announcement" description="Only approved announcements can be published." />}
          {annId && ann.loading && <LoadingState label="Loading announcement…" />}
          {ann.error && <ErrorState error={ann.error} onRetry={ann.reload} />}
          {a && (
            <>
              <Card title="Preview">
                <LedPreview item={a} screens={targets.filter((t) => selected.includes(t._id))} />
              </Card>

              <Card title="2. Screens (approved for this announcement)">
                {notAllowed.length > 0 && (
                  <p className="mb-3 flex items-start gap-2 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900 ring-1 ring-amber-200">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
                    {notAllowed.length} screen(s) you selected were not approved for this announcement and are not listed. The Principal approves the target screens.
                  </p>
                )}
                {targets.length === 0 && <p className="text-sm text-slate-500">This announcement has no target screens.</p>}
                <ul className="grid gap-2 sm:grid-cols-2">
                  {targets.map((t) => {
                    const blocked = t.displayStatus === 'maintenance' || t.displayStatus === 'disabled';
                    return (
                      <li key={t._id}>
                        <label className={`flex items-center gap-2 rounded-lg px-3 py-2 text-sm ring-1 ${blocked ? 'cursor-not-allowed opacity-60 ring-slate-200' : 'cursor-pointer ring-slate-200 has-[:checked]:bg-navy-50 has-[:checked]:ring-navy-300'}`}>
                          <input type="checkbox" checked={selected.includes(t._id)} disabled={blocked} onChange={() => toggle(t._id)} />
                          <span className="min-w-0 flex-1 truncate">{t.name}</span>
                          {blocked ? <StatusBadge status="connecting" label={humanize(t.displayStatus)} /> : t.integrationMode && <StatusBadge status={t.integrationMode} />}
                        </label>
                      </li>
                    );
                  })}
                </ul>
                <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs text-slate-500">{selected.length} selected</span>
                  <Button onClick={publish} loading={busy} disabled={!selected.length || busy}>
                    <Send className="h-4 w-4" aria-hidden /> {a.status === 'published' || a.status === 'scheduled' ? 'Publish again' : 'Publish'} to {selected.length} screen(s)
                  </Button>
                </div>
                <div className="mt-3"><Notice type="error" onClose={error ? () => setError('') : undefined}>{error}</Notice></div>
              </Card>

              {deliveries.length > 0 && (
                <Card title="3. Delivery status (live)">
                  <p className="mb-3 flex items-start gap-2 text-xs text-slate-500">
                    <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
                    States come from the gateway and display acknowledgements. “(simulated)” means a browser display page, not a physical LED.
                  </p>
                  <ul className="divide-y divide-slate-100">
                    {deliveries.map((d) => (
                      <li key={d._id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
                        <div className="min-w-0">
                          <Link to={`/screens/${d.screen?._id}`} className="font-medium text-slate-800 hover:underline">{d.screen?.name || 'Screen'}</Link>
                          {d.errorMessage && <p className="text-xs text-red-700">{d.errorCode ? `${d.errorCode}: ` : ''}{d.errorMessage}</p>}
                          {!d.errorMessage && d.history?.length > 0 && <p className="text-xs text-slate-500">{d.history[d.history.length - 1].detail}</p>}
                        </div>
                        <div className="flex items-center gap-2">
                          <DeliveryBadge state={d.state} label={d.stateLabel} isSimulated={d.isSimulated} />
                          {RETRYABLE.has(d.state) && (
                            <button type="button" onClick={() => retry(d)} className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-navy-700 ring-1 ring-navy-200 hover:bg-navy-50">
                              <RotateCcw className="h-3 w-3" aria-hidden /> Retry
                            </button>
                          )}
                        </div>
                      </li>
                    ))}
                  </ul>
                </Card>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
```

### `frontend/src/pages/screens/DisplayHistoryPage.jsx`

**Purpose:** NEW. Display History.

```jsx
import { ArrowLeft, ChevronDown, ChevronUp, History, RotateCcw, Search } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { displayApi, screensApi } from '../../api/endpoints.js';
import { PERM } from '../../auth/permissions.js';
import { useAuth } from '../../auth/useAuth.js';
import DeliveryBadge from '../../components/led/DeliveryBadge.jsx';
import { EmptyState, ErrorState, LoadingState } from '../../components/ui/States.jsx';
import { useToast } from '../../components/ui/ToastContext.js';
import { DELIVERY_STATES } from '../../display/displayMeta.js';
import { useApi } from '../../hooks/useApi.js';
import { useLiveEvent } from '../../realtime/RealtimeContext.js';
import { formatDateTime, humanize } from '../../utils/format.js';

/**
 * DISPLAY HISTORY  —  /screens/history?screen=<id>
 * Every publishing attempt per screen with its full, append-only state trail
 * (queued → gateway received → controller accepted → display confirmed / failed / unknown).
 * Read-only: history cannot be edited from the UI or the API.
 */
export default function DisplayHistoryPage() {
  const { can } = useAuth();
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const screen = params.get('screen') || '';
  const [state, setState] = useState('');
  const [simulated, setSimulated] = useState('');
  const [search, setSearch] = useState('');
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState(null);

  useEffect(() => {
    const t = setTimeout(() => setQ(search.trim()), 300);
    return () => clearTimeout(t);
  }, [search]);
  useEffect(() => setPage(1), [screen, state, simulated, q]);

  const screens = useApi((opts) => screensApi.list({ limit: 100 }, opts), []);
  const { data, meta, error, loading, reload } = useApi(
    (opts) => displayApi.deliveries({ screen: screen || undefined, state: state || undefined, simulated: simulated || undefined, search: q || undefined, page, limit: 20 }, opts),
    [screen, state, simulated, q, page],
  );
  useLiveEvent('delivery:update', () => reload());

  const retry = async (d) => {
    try {
      await displayApi.retry(d._id);
      toast.success('Retry started.');
      reload();
    } catch (err) {
      toast.error(err.message);
    }
  };

  const selectCls = 'rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm';

  return (
    <div className="space-y-4 pb-20 md:pb-0">
      <Link to="/screens" className="inline-flex items-center gap-1 text-sm font-medium text-navy-700 hover:underline">
        <ArrowLeft className="h-4 w-4" aria-hidden /> LED screens
      </Link>
      <div>
        <h1 className="text-xl font-bold text-slate-900 sm:text-2xl">Display History</h1>
        <p className="text-sm text-slate-500">Every publishing attempt and what each screen reported</p>
      </div>

      <div className="flex flex-col gap-2 lg:flex-row">
        <label className="relative flex-1">
          <span className="sr-only">Search by announcement title</span>
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden />
          <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search announcement title" className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm" />
        </label>
        <select className={selectCls} value={screen} onChange={(e) => setParams(e.target.value ? { screen: e.target.value } : {})} aria-label="Screen">
          <option value="">All screens</option>
          {(screens.data || []).map((s) => <option key={s._id} value={s._id}>{s.name}</option>)}
        </select>
        <select className={selectCls} value={state} onChange={(e) => setState(e.target.value)} aria-label="State">
          <option value="">All states</option>
          {Object.entries(DELIVERY_STATES).map(([v, m]) => <option key={v} value={v}>{m.label}</option>)}
        </select>
        <select className={selectCls} value={simulated} onChange={(e) => setSimulated(e.target.value)} aria-label="Simulated or physical">
          <option value="">Simulated & physical</option>
          <option value="true">Simulated only</option>
          <option value="false">Physical only</option>
        </select>
      </div>

      {loading && <LoadingState label="Loading history…" />}
      {error && <ErrorState error={error} onRetry={reload} />}
      {data?.length === 0 && <EmptyState title="No publishing attempts" description="Nothing has been published with these filters." icon={History} />}

      {data?.length > 0 && (
        <ul className="divide-y divide-slate-100 rounded-2xl bg-white shadow-sm ring-1 ring-slate-200/70">
          {data.map((d) => (
            <li key={d._id} className="px-4 py-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-slate-900">
                    <Link to={`/announcements/${d.announcement?._id}`} className="hover:underline">{d.announcement?.title}</Link>
                    <span className="text-slate-400"> → </span>
                    <Link to={`/screens/${d.screen?._id}`} className="hover:underline">{d.screen?.name || 'screen'}</Link>
                  </p>
                  <p className="text-xs text-slate-500">
                    {formatDateTime(d.createdAt)} · {d.initiatedBy?.name || 'system'} · {humanize(d.trigger)} · adapter {d.adapter}
                    {d.retryCount ? ` · ${d.retryCount} retr${d.retryCount === 1 ? 'y' : 'ies'}` : ''}
                  </p>
                  {d.errorMessage && <p className="text-xs text-red-700">{d.errorCode}: {d.errorMessage}</p>}
                </div>
                <div className="flex items-center gap-2">
                  <DeliveryBadge state={d.state} label={d.stateLabel} isSimulated={d.isSimulated} />
                  {can(PERM.ANN_PUBLISH) && (d.state === 'failed' || d.state === 'unknown') && (
                    <button type="button" onClick={() => retry(d)} className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-navy-700 ring-1 ring-navy-200 hover:bg-navy-50">
                      <RotateCcw className="h-3 w-3" aria-hidden /> Retry
                    </button>
                  )}
                  <button type="button" onClick={() => setOpen(open === d._id ? null : d._id)} className="rounded p-1 text-slate-400 hover:text-slate-600" aria-expanded={open === d._id} aria-label="Show state history">
                    {open === d._id ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                  </button>
                </div>
              </div>
              {open === d._id && (
                <ol className="mt-3 space-y-1.5 border-l-2 border-slate-200 pl-4 text-xs">
                  {d.history.map((h, i) => (
                    <li key={i}>
                      <span className="font-medium text-slate-700">{h.label}</span>
                      <span className="text-slate-400"> · {formatDateTime(h.at)}</span>
                      {h.detail && <span className="block text-slate-500">{h.detail}</span>}
                    </li>
                  ))}
                </ol>
              )}
            </li>
          ))}
        </ul>
      )}

      {meta && meta.totalPages > 1 && (
        <nav className="flex items-center justify-center gap-3 text-sm" aria-label="Pagination">
          <button type="button" disabled={page <= 1} onClick={() => setPage((p) => p - 1)} className="rounded-lg bg-white px-3 py-1.5 ring-1 ring-slate-200 disabled:opacity-50">Previous</button>
          <span className="text-slate-500">Page {meta.page} of {meta.totalPages}</span>
          <button type="button" disabled={page >= meta.totalPages} onClick={() => setPage((p) => p + 1)} className="rounded-lg bg-white px-3 py-1.5 ring-1 ring-slate-200 disabled:opacity-50">Next</button>
        </nav>
      )}
    </div>
  );
}
```

### `frontend/src/pages/screens/ScreenMonitoringPage.jsx`

**Purpose:** NEW. Screen Monitoring, gateways, branding.

```jsx
import { Activity, AlertTriangle, ArrowLeft, Copy, ImagePlus, KeyRound, MonitorPlay, Plus, Radio, Save, Wifi, WifiOff } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { displayApi, gatewaysApi, mediaApi, screensApi } from '../../api/endpoints.js';
import { PERM } from '../../auth/permissions.js';
import { useAuth } from '../../auth/useAuth.js';
import DeliveryBadge from '../../components/led/DeliveryBadge.jsx';
import { Card, StatCard } from '../../components/ui/Card.jsx';
import Dialog from '../../components/ui/Dialog.jsx';
import { Button, Field, TextInput } from '../../components/ui/Form.jsx';
import { ErrorState, LoadingState } from '../../components/ui/States.jsx';
import StatusBadge from '../../components/ui/StatusBadge.jsx';
import { useToast } from '../../components/ui/ToastContext.js';
import { DELIVERY_STATES } from '../../display/displayMeta.js';
import { useApi } from '../../hooks/useApi.js';
import { useLiveEvent, useRealtime } from '../../realtime/RealtimeContext.js';
import { absoluteMediaUrl } from '../../realtime/socketUrl.js';
import { formatDateTime, humanize, timeAgo } from '../../utils/format.js';

/**
 * SCREEN MONITORING  —  /screens/monitoring   (screens:monitor)
 * Live connectivity of every screen and gateway, last 24 h delivery outcomes, recent problems,
 * gateway registration/keys (Super Admin) and display branding (college name + logo).
 * Status comes from heartbeats and acknowledgements only — never assumed.
 */
function KeyDialog({ shown, onClose, toast }) {
  if (!shown) return null;
  const copy = () => navigator.clipboard?.writeText(shown.apiKey).then(() => toast.success('Copied.'), () => toast.error('Copy failed — select it manually.'));
  return (
    <Dialog open title={`Gateway key — ${shown.gateway.name}`} onClose={onClose} footer={<Button onClick={onClose}>Done</Button>}>
      <div className="space-y-3 text-sm">
        <p className="font-medium text-amber-800">Copy this key now — it is shown only once. Put it in the gateway agent's environment (GATEWAY_KEY), never in source code.</p>
        <dl className="space-y-1 text-xs">
          <div><dt className="inline text-slate-500">GATEWAY_ID=</dt><dd className="inline break-all font-mono">{String(shown.gateway._id)}</dd></div>
          <div><dt className="inline text-slate-500">GATEWAY_KEY=</dt><dd className="inline break-all font-mono">{shown.apiKey}</dd></div>
        </dl>
        <Button variant="secondary" onClick={copy}><Copy className="h-4 w-4" aria-hidden /> Copy key</Button>
      </div>
    </Dialog>
  );
}

function Branding({ toast }) {
  const branding = useApi((opts) => displayApi.branding(opts), []);
  const [name, setName] = useState(null);
  const [busy, setBusy] = useState('');
  useEffect(() => {
    if (branding.data && name === null) setName(branding.data.collegeName || '');
  }, [branding.data, name]);

  const save = async (body, label) => {
    setBusy(label);
    try {
      await displayApi.updateBranding(body);
      toast.success('Branding updated. Open displays refresh automatically.');
      branding.reload();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy('');
    }
  };

  const onLogo = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!/^image\/(png|jpeg|webp|gif)$/.test(file.type)) return toast.error('Choose a PNG, JPEG, WebP or GIF image.');
    if (file.size > 10 * 1024 * 1024) return toast.error('Logo must be under 10 MB.');
    setBusy('logo');
    try {
      const { data } = await mediaApi.upload(file, { purpose: 'logo' });
      await displayApi.updateBranding({ logoMediaId: data._id });
      toast.success('Logo updated.');
      branding.reload();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy('');
    }
  };

  return (
    <Card title="Display branding">
      {branding.loading && <LoadingState />}
      {branding.error && <ErrorState error={branding.error} onRetry={branding.reload} />}
      {branding.data && name !== null && (
        <div className="space-y-3">
          <Field label="College name (shown on idle displays)">
            <div className="flex gap-2">
              <TextInput value={name} onChange={(e) => setName(e.target.value)} maxLength={120} />
              <Button variant="secondary" loading={busy === 'name'} onClick={() => save({ collegeName: name.trim() }, 'name')}><Save className="h-4 w-4" aria-hidden /></Button>
            </div>
          </Field>
          <div className="flex flex-wrap items-center gap-3">
            {branding.data.logoUrl ? (
              <img src={absoluteMediaUrl(branding.data.logoUrl)} alt="College logo" className="h-14 w-auto rounded bg-slate-900 p-1" />
            ) : (
              <span className="text-xs text-slate-400">No logo yet</span>
            )}
            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-white px-3 py-2 text-sm font-medium text-slate-700 ring-1 ring-slate-200 hover:bg-slate-50">
              <ImagePlus className="h-4 w-4" aria-hidden /> {busy === 'logo' ? 'Uploading…' : 'Upload logo'}
              <input type="file" className="sr-only" accept="image/png,image/jpeg,image/webp,image/gif" onChange={onLogo} disabled={Boolean(busy)} />
            </label>
            {branding.data.logoUrl && (
              <Button variant="ghost" onClick={() => save({ logoMediaId: null }, 'nologo')} loading={busy === 'nologo'}>Remove logo</Button>
            )}
          </div>
        </div>
      )}
    </Card>
  );
}

export default function ScreenMonitoringPage() {
  const { can } = useAuth();
  const toast = useToast();
  const { connected } = useRealtime();
  const { data, error, loading, reload, refreshing } = useApi((opts) => screensApi.monitoring(opts), [], { pollMs: 30000 });
  const [registerOpen, setRegisterOpen] = useState(false);
  const [gwForm, setGwForm] = useState({ name: '', location: '' });
  const [gwBusy, setGwBusy] = useState('');
  const [shownKey, setShownKey] = useState(null);
  const canManage = can(PERM.SCREENS_MANAGE);

  useLiveEvent(['screen:online', 'screen:offline', 'screen:status', 'gateway:status', 'delivery:update'], () => reload());

  if (loading) return <LoadingState label="Loading monitoring…" />;
  if (error) return <ErrorState error={error} onRetry={reload} />;
  const { counts, screens, gateways, last24h, recentProblems, generatedAt } = data;

  const gwAction = async (label, fn, okMsg) => {
    setGwBusy(label);
    try {
      const { data: r } = await fn();
      if (r?.apiKey) setShownKey(r);
      if (okMsg) toast.success(okMsg);
      reload();
      return r;
    } catch (err) {
      toast.error(err.message);
      return null;
    } finally {
      setGwBusy('');
    }
  };

  const register = async (e) => {
    e.preventDefault();
    if (gwForm.name.trim().length < 2) return toast.error('Gateway name must be at least 2 characters.');
    const r = await gwAction('register', () => gatewaysApi.register({ name: gwForm.name.trim(), location: gwForm.location.trim() }), 'Gateway registered.');
    if (r) {
      setRegisterOpen(false);
      setGwForm({ name: '', location: '' });
    }
  };

  return (
    <div className="space-y-4 pb-20 md:pb-0">
      <Link to="/screens" className="inline-flex items-center gap-1 text-sm font-medium text-navy-700 hover:underline">
        <ArrowLeft className="h-4 w-4" aria-hidden /> LED screens
      </Link>
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h1 className="text-xl font-bold text-slate-900 sm:text-2xl">Screen Monitoring</h1>
          <p className="text-sm text-slate-500">Updated {timeAgo(generatedAt)}{refreshing ? ' · refreshing…' : ''}</p>
        </div>
        <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ring-1 ${connected ? 'bg-emerald-50 text-emerald-700 ring-emerald-200' : 'bg-amber-50 text-amber-800 ring-amber-200'}`}>
          {connected ? <Wifi className="h-3.5 w-3.5" aria-hidden /> : <WifiOff className="h-3.5 w-3.5" aria-hidden />}
          {connected ? 'Live updates on' : 'Live updates off — polling every 30 s'}
        </span>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatCard label="Online" value={counts.online} icon={Activity} tone="green" hint={`of ${counts.total} screens`} />
        <StatCard label="Offline" value={counts.offline} icon={WifiOff} tone="red" />
        <StatCard label="Unknown" value={counts.unknown} icon={AlertTriangle} tone="slate" hint="never reported" />
        <StatCard label="Maintenance / disabled" value={counts.maintenance + counts.disabled} icon={Radio} tone="amber" hint={`${counts.simulated} simulated · ${counts.hardware} physical`} />
      </div>

      <Card title="Deliveries in the last 24 hours">
        <div className="flex flex-wrap gap-2">
          {Object.entries(DELIVERY_STATES).map(([k, m]) => (
            <span key={k} className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ring-1 ring-inset ${m.cls}`}>
              {m.label} <strong>{last24h[k] || 0}</strong>
            </span>
          ))}
        </div>
      </Card>

      <Card title="Screens">
        <div className="-mx-4 overflow-x-auto sm:mx-0">
          <table className="min-w-full text-left text-sm">
            <thead className="text-xs uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-4 py-2 font-medium">Screen</th>
                <th className="px-4 py-2 font-medium">Status</th>
                <th className="px-4 py-2 font-medium">Heartbeat</th>
                <th className="px-4 py-2 font-medium">Gateway</th>
                <th className="px-4 py-2 font-medium">Showing</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {screens.map((s) => (
                <tr key={s._id}>
                  <td className="px-4 py-2">
                    <Link to={`/screens/${s._id}`} className="font-medium text-slate-900 hover:underline">{s.name}</Link>
                    <p className="text-xs text-slate-500">{s.code} · {humanize(s.integrationMode)}{s.isDemo ? ' · demo' : ''}</p>
                  </td>
                  <td className="px-4 py-2">
                    <div className="flex flex-wrap gap-1">
                      <StatusBadge status={s.connectionStatus} />
                      {s.displayStatus !== 'active' && <StatusBadge status="connecting" label={humanize(s.displayStatus)} />}
                    </div>
                    {s.integrationMode === 'simulated' && <p className="mt-0.5 text-xs text-slate-500"><MonitorPlay className="mr-1 inline h-3 w-3" aria-hidden />{s.liveReceivers || 0} display page(s) open</p>}
                  </td>
                  <td className="px-4 py-2 text-xs text-slate-600">{timeAgo(s.lastHeartbeatAt)}</td>
                  <td className="px-4 py-2 text-xs text-slate-600">{s.gateway ? `${s.gateway.name} (${s.gateway.isSimulated ? 'simulated' : s.gateway.status})` : '—'}</td>
                  <td className="max-w-[16rem] truncate px-4 py-2 text-xs text-slate-600">{s.currentContent?.title || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card
          title="Gateways"
          action={canManage && (
            <Button variant="secondary" className="!px-3 !py-1.5" onClick={() => setRegisterOpen(true)}>
              <Plus className="h-4 w-4" aria-hidden /> Register gateway
            </Button>
          )}
        >
          <ul className="divide-y divide-slate-100">
            {gateways.map((g) => (
              <li key={g._id} className="py-2 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-medium text-slate-900">{g.name}</p>
                    <p className="text-xs text-slate-500">
                      {g.isSimulated ? 'Built-in simulated gateway' : `${humanize(g.type)} · last heartbeat ${timeAgo(g.lastHeartbeatAt)}`}
                      {g.apiKeyPrefix ? ` · key ${g.apiKeyPrefix}…` : ''}
                      {g.supportedAdapters?.length ? ` · adapters: ${g.supportedAdapters.join(', ')}` : ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <StatusBadge status={g.isSimulated ? 'simulated' : g.isActive ? g.status : 'offline'} label={!g.isActive ? 'Disabled' : undefined} />
                    {canManage && !g.isSimulated && (
                      <>
                        <button type="button" disabled={Boolean(gwBusy)} onClick={() => gwAction(`rot-${g._id}`, () => gatewaysApi.rotateKey(g._id), 'Key rotated. The old key no longer works.')} className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-navy-700 ring-1 ring-navy-200 hover:bg-navy-50">
                          <KeyRound className="h-3 w-3" aria-hidden /> New key
                        </button>
                        <button type="button" disabled={Boolean(gwBusy)} onClick={() => gwAction(`act-${g._id}`, () => gatewaysApi.update(g._id, { isActive: !g.isActive }), g.isActive ? 'Gateway disabled.' : 'Gateway enabled.')} className="rounded-md px-2 py-1 text-xs font-medium text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50">
                          {g.isActive ? 'Disable' : 'Enable'}
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-xs text-slate-500">A physical gateway shows “online” only while its agent is connected and sending heartbeats.</p>
        </Card>

        <Card title="Recent problems (24 h)">
          {!recentProblems.length && <p className="text-sm text-slate-500">No failed or unconfirmed deliveries.</p>}
          <ul className="divide-y divide-slate-100">
            {recentProblems.map((d) => (
              <li key={d._id} className="py-2 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="min-w-0 truncate"><span className="font-medium">{d.announcement?.title}</span> → {d.screen?.name}</p>
                  <DeliveryBadge state={d.state} label={d.stateLabel} isSimulated={d.isSimulated} />
                </div>
                <p className="text-xs text-slate-500">{formatDateTime(d.createdAt)}{d.errorMessage ? ` · ${d.errorMessage}` : ''}</p>
              </li>
            ))}
          </ul>
          <Link to="/screens/history" className="mt-2 inline-block text-xs font-medium text-navy-700 hover:underline">Full display history</Link>
        </Card>
      </div>

      {can(PERM.SETTINGS_MANAGE) && <Branding toast={toast} />}

      <Dialog
        open={registerOpen}
        title="Register a physical gateway"
        onClose={() => setRegisterOpen(false)}
        footer={
          <>
            <Button variant="secondary" onClick={() => setRegisterOpen(false)}>Cancel</Button>
            <Button onClick={register} loading={gwBusy === 'register'}>Register</Button>
          </>
        }
      >
        <form onSubmit={register} className="space-y-3">
          <Field label="Name"><TextInput value={gwForm.name} onChange={(e) => setGwForm((f) => ({ ...f, name: e.target.value }))} maxLength={100} placeholder="Block A Raspberry Pi" /></Field>
          <Field label="Location"><TextInput value={gwForm.location} onChange={(e) => setGwForm((f) => ({ ...f, location: e.target.value }))} maxLength={200} placeholder="Server room, Block A" /></Field>
          <p className="text-xs text-slate-500">You'll get an API key once. The gateway agent connects outbound to this server with it; nothing is sent to any LED controller until a verified adapter is installed on the gateway.</p>
        </form>
      </Dialog>

      <KeyDialog shown={shownKey} onClose={() => setShownKey(null)} toast={toast} />
    </div>
  );
}
```

### `frontend/src/pages/simulator/SimulatorIndexPage.jsx`

**Purpose:** UPDATED. Links to /display/<slug>.

```jsx
import { ExternalLink, Info, MonitorPlay, Upload } from 'lucide-react';
import { useEffect, useState } from 'react';
import { screensApi } from '../../api/endpoints.js';
import LedDisplay, { DEFAULT_SETTINGS } from '../../components/led/LedDisplay.jsx';
import { Card } from '../../components/ui/Card.jsx';
import { EmptyState, ErrorState, LoadingState } from '../../components/ui/States.jsx';
import { useApi } from '../../hooks/useApi.js';

const PRESET_SIZES = [
  { label: 'Gate banner 384×96', widthPx: 384, heightPx: 96 },
  { label: 'Lobby panel 256×128', widthPx: 256, heightPx: 128 },
  { label: 'Full HD 1920×1080', widthPx: 1920, heightPx: 1080 },
];

const inputCls =
  'w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-navy-500 focus:ring-2 focus:ring-navy-100';

export default function SimulatorIndexPage() {
  const screens = useApi((opts) => screensApi.list({ integrationMode: 'simulated', limit: 100 }, opts), []);

  // ---- Local preview playground (nothing is saved or sent anywhere) ----
  const [contentType, setContentType] = useState('scrolling_text');
  const [text, setText] = useState('Welcome to campus! Mid-semester exams begin Monday at 9:30 AM.');
  const [settings, setSettings] = useState(DEFAULT_SETTINGS);
  const [sizeIdx, setSizeIdx] = useState(0);
  const [mediaUrl, setMediaUrl] = useState(null);
  const [fileError, setFileError] = useState('');

  useEffect(() => () => mediaUrl && URL.revokeObjectURL(mediaUrl), [mediaUrl]);

  const set = (key) => (e) => {
    const v = e.target.type === 'number' || e.target.type === 'range' ? Number(e.target.value) : e.target.value;
    setSettings((s) => ({ ...s, [key]: v }));
  };

  const onFile = (e) => {
    setFileError('');
    const file = e.target.files?.[0];
    if (!file) return;
    const wantImage = contentType === 'image';
    const okType = wantImage ? /^image\/(png|jpeg|webp|gif)$/.test(file.type) : /^video\/(mp4|webm)$/.test(file.type);
    if (!okType) {
      setFileError(wantImage ? 'Choose a PNG, JPEG, WebP or GIF image.' : 'Choose an MP4 or WebM video.');
      return;
    }
    const limit = wantImage ? 10 : 50;
    if (file.size > limit * 1024 * 1024) {
      setFileError(`File is larger than ${limit} MB.`);
      return;
    }
    if (mediaUrl) URL.revokeObjectURL(mediaUrl);
    setMediaUrl(URL.createObjectURL(file));
  };

  const previewItem = { title: 'Preview', contentType, content: { text }, displaySettings: settings };
  const isText = contentType === 'scrolling_text' || contentType === 'static_text';

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold text-slate-900 sm:text-2xl">LED Simulator</h1>
        <p className="text-sm text-slate-500">Browser-based stand-in for LED screens while real controller details are unknown</p>
      </div>

      <p className="flex items-start gap-2 rounded-xl bg-violet-50 px-4 py-3 text-sm text-violet-900 ring-1 ring-violet-200">
        <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
        Everything on this page is a simulation. Opening a simulated display does not send anything to a physical LED screen.
      </p>

      <Card title="Simulated displays">
        {screens.loading && <LoadingState label="Loading simulated screens…" />}
        {screens.error && <ErrorState error={screens.error} onRetry={screens.reload} />}
        {screens.data?.length === 0 && (
          <EmptyState title="No simulated screens" description="Run `npm run seed` in the backend to create the demo screens." icon={MonitorPlay} />
        )}
        {screens.data?.length > 0 && (
          <ul className="grid gap-2 sm:grid-cols-3">
            {screens.data.map((s) => (
              <li key={s._id}>
                <a
                  href={s.displayUrl || `/display/${s.slug}`}
                  target="_blank"
                  rel="noreferrer"
                  className="flex items-center justify-between gap-2 rounded-xl bg-navy-900 px-4 py-3 text-sm font-medium text-white hover:bg-navy-800"
                >
                  <span className="min-w-0"><span className="block truncate">{s.name}</span><span className="block truncate text-xs font-normal opacity-70">{s.displayUrl}</span></span>
                  <ExternalLink className="h-4 w-4 shrink-0 opacity-70" aria-hidden />
                </a>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <div className="grid gap-4 lg:grid-cols-5">
        <Card title="Content preview (local only)" className="lg:col-span-3">
          <div className="rounded-xl bg-slate-900 p-3">
            <LedDisplay item={previewItem} dimensions={PRESET_SIZES[sizeIdx]} mediaUrl={mediaUrl} />
          </div>
          <p className="mt-2 text-xs text-slate-500">
            Preview of {PRESET_SIZES[sizeIdx].widthPx}×{PRESET_SIZES[sizeIdx].heightPx} px panel. To save content, use the Display Preview Studio (Announcements → Preview Studio).
          </p>
        </Card>

        <Card title="Display settings" className="lg:col-span-2">
          <form className="grid gap-3 text-sm" onSubmit={(e) => e.preventDefault()}>
            <label className="grid gap-1">
              <span className="font-medium text-slate-700">Panel size</span>
              <select className={inputCls} value={sizeIdx} onChange={(e) => setSizeIdx(Number(e.target.value))}>
                {PRESET_SIZES.map((p, i) => (
                  <option key={p.label} value={i}>{p.label}</option>
                ))}
              </select>
            </label>

            <label className="grid gap-1">
              <span className="font-medium text-slate-700">Content type</span>
              <select className={inputCls} value={contentType} onChange={(e) => { setContentType(e.target.value); setMediaUrl(null); setFileError(''); }}>
                <option value="scrolling_text">Scrolling text</option>
                <option value="static_text">Static text</option>
                <option value="image">Image</option>
                <option value="video">Video</option>
              </select>
            </label>

            {isText ? (
              <>
                <label className="grid gap-1">
                  <span className="font-medium text-slate-700">Message</span>
                  <textarea className={inputCls} rows={3} maxLength={1000} value={text} onChange={(e) => setText(e.target.value)} />
                  <span className="text-right text-xs text-slate-400">{text.length}/1000</span>
                </label>
                <div className="grid grid-cols-2 gap-3">
                  <label className="grid gap-1">
                    <span className="font-medium text-slate-700">Text color</span>
                    <input type="color" className="h-9 w-full rounded-lg border border-slate-200" value={settings.textColor} onChange={set('textColor')} />
                  </label>
                  <label className="grid gap-1">
                    <span className="font-medium text-slate-700">Background</span>
                    <input type="color" className="h-9 w-full rounded-lg border border-slate-200" value={settings.backgroundColor} onChange={set('backgroundColor')} />
                  </label>
                </div>
                <label className="grid gap-1">
                  <span className="font-medium text-slate-700">Font size: {settings.fontSizePx}px</span>
                  <input type="range" min={8} max={Math.min(400, PRESET_SIZES[sizeIdx].heightPx)} value={settings.fontSizePx} onChange={set('fontSizePx')} />
                </label>
                <label className="grid gap-1">
                  <span className="font-medium text-slate-700">Animation</span>
                  <select className={inputCls} value={settings.animation} onChange={set('animation')}>
                    <option value="none">None</option>
                    <option value="scroll_left">Scroll left</option>
                    <option value="scroll_right">Scroll right</option>
                    <option value="fade">Fade</option>
                    <option value="blink">Blink</option>
                  </select>
                </label>
                {contentType === 'scrolling_text' && (
                  <label className="grid gap-1">
                    <span className="font-medium text-slate-700">Scroll speed: {settings.scrollSpeed}</span>
                    <input type="range" min={1} max={10} value={settings.scrollSpeed} onChange={set('scrollSpeed')} />
                  </label>
                )}
              </>
            ) : (
              <label className="grid gap-1">
                <span className="font-medium text-slate-700">{contentType === 'image' ? 'Image file' : 'Video file'}</span>
                <span className="flex items-center gap-2 rounded-lg border border-dashed border-slate-300 px-3 py-2 text-slate-500">
                  <Upload className="h-4 w-4" aria-hidden />
                  <input
                    type="file"
                    accept={contentType === 'image' ? 'image/png,image/jpeg,image/webp,image/gif' : 'video/mp4,video/webm'}
                    onChange={onFile}
                    className="w-full text-xs"
                  />
                </span>
                <span className="text-xs text-slate-400">Previewed in your browser only — not uploaded.</span>
                {fileError && <span className="text-xs font-medium text-red-600">{fileError}</span>}
              </label>
            )}

            <button
              type="button"
              onClick={() => { setSettings(DEFAULT_SETTINGS); setText(''); setMediaUrl(null); }}
              className="rounded-lg bg-white px-3 py-2 font-medium text-slate-700 ring-1 ring-slate-200 hover:bg-slate-50"
            >
              Reset preview
            </button>
          </form>
        </Card>
      </div>
    </div>
  );
}
```

### `frontend/src/pages/announcements/AnnouncementsPage.jsx`

**Purpose:** UPDATED. Preview Studio link.

```jsx
import { CalendarClock, ChevronRight, History, Megaphone, Monitor, Plus, Search, User, Palette } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { announcementsApi } from '../../api/endpoints.js';
import { PERM } from '../../auth/permissions.js';
import { useAuth } from '../../auth/useAuth.js';
import { AnnouncementStatusBadge, CategoryBadge, PriorityBadge } from '../../components/announcements/AnnouncementBadges.jsx';
import { Button, SelectInput, TextInput } from '../../components/ui/Form.jsx';
import { EmptyState, ErrorState, LoadingState } from '../../components/ui/States.jsx';
import { useApi } from '../../hooks/useApi.js';
import { CATEGORIES, SORTS, STATUSES } from '../../utils/announcementMeta.js';
import { formatWindow } from '../../utils/datetime.js';
import { timeAgo } from '../../utils/format.js';

const PAGE_SIZE = 10;

function useDebounced(value, ms = 350) {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}

export default function AnnouncementsPage() {
  const { can } = useAuth();
  const canCreate = can(PERM.ANN_CREATE) || can(PERM.EMERGENCY_CREATE);
  const canFilterMine = can(PERM.ANN_READ_OWN) || can(PERM.EMERGENCY_CREATE);

  // Filters live in the URL so Back/refresh/sharing keep them.
  const [params, setParams] = useSearchParams();
  const status = params.get('status') || '';
  const category = params.get('category') || '';
  const sort = params.get('sort') || 'newest';
  const mine = params.get('mine') === 'true';
  const page = Number(params.get('page')) || 1;
  const [search, setSearch] = useState(params.get('search') || '');
  const debounced = useDebounced(search.trim());

  const setParam = (key, value) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    if (key !== 'page') next.delete('page');
    setParams(next, { replace: true });
  };

  useEffect(() => {
    if ((params.get('search') || '') !== debounced) setParam('search', debounced);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debounced]);

  const stats = useApi((opts) => announcementsApi.stats(opts), []);
  const list = useApi(
    (opts) =>
      announcementsApi.list(
        {
          page,
          limit: PAGE_SIZE,
          sort,
          search: params.get('search') || undefined,
          status: status || undefined,
          category: category || undefined,
          mine: mine ? 'true' : undefined,
        },
        opts,
      ),
    [params.toString()],
  );

  const filtersActive = Boolean(status || category || params.get('search') || mine);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900 sm:text-2xl">Announcements</h1>
          <p className="text-sm text-slate-500">Create, track and review campus announcements</p>
        </div>
        <div className="flex gap-2">
          <Link to="/announcements/history" className="inline-flex items-center gap-1.5 rounded-lg bg-white px-3 py-2.5 text-sm font-medium text-slate-700 ring-1 ring-slate-200 hover:bg-slate-50">
            <History className="h-4 w-4" aria-hidden /> <span className="hidden sm:inline">History</span>
          </Link>
          {canCreate && (
            <Link to="/studio" className="inline-flex items-center gap-1.5 rounded-lg bg-white px-3 py-2.5 text-sm font-medium text-slate-700 ring-1 ring-slate-200 hover:bg-slate-50">
              <Palette className="h-4 w-4" aria-hidden /> <span className="hidden sm:inline">Preview Studio</span>
            </Link>
          )}
          {canCreate && (
            <Link to="/announcements/new" className="inline-flex items-center gap-1.5 rounded-lg bg-navy-900 px-4 py-2.5 text-sm font-medium text-white hover:bg-navy-800">
              <Plus className="h-4 w-4" aria-hidden /> New
            </Link>
          )}
        </div>
      </div>

      {/* Status chips with counts (click to filter) */}
      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0" role="tablist" aria-label="Filter by status">
        <button
          type="button"
          role="tab"
          aria-selected={!status}
          onClick={() => setParam('status', '')}
          className={`shrink-0 rounded-full px-3 py-1.5 text-sm font-medium ring-1 ${!status ? 'bg-navy-900 text-white ring-navy-900' : 'bg-white text-slate-600 ring-slate-200'}`}
        >
          All {stats.data ? `(${stats.data.total})` : ''}
        </button>
        {STATUSES.map((s) => (
          <button
            key={s.value}
            type="button"
            role="tab"
            aria-selected={status === s.value}
            onClick={() => setParam('status', status === s.value ? '' : s.value)}
            className={`shrink-0 rounded-full px-3 py-1.5 text-sm font-medium ring-1 ${status === s.value ? 'bg-navy-900 text-white ring-navy-900' : 'bg-white text-slate-600 ring-slate-200'}`}
          >
            {s.label} {stats.data ? `(${stats.data.byStatus[s.value] ?? 0})` : ''}
          </button>
        ))}
      </div>

      <div className="grid gap-2 sm:grid-cols-[1fr_auto_auto]">
        <label className="relative">
          <span className="sr-only">Search announcements</span>
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden />
          <TextInput type="search" maxLength={100} placeholder="Search title or message" value={search} onChange={(e) => setSearch(e.target.value)} className="pl-9" />
        </label>
        <SelectInput aria-label="Filter by category" value={category} onChange={(e) => setParam('category', e.target.value)}>
          <option value="">All categories</option>
          {CATEGORIES.map((c) => (
            <option key={c.value} value={c.value}>{c.label}</option>
          ))}
        </SelectInput>
        <SelectInput aria-label="Sort" value={sort} onChange={(e) => setParam('sort', e.target.value === 'newest' ? '' : e.target.value)}>
          {SORTS.map((s) => (
            <option key={s.value} value={s.value}>{s.label}</option>
          ))}
        </SelectInput>
      </div>

      <div className="flex flex-wrap items-center gap-3 text-sm">
        {canFilterMine && (
          <label className="inline-flex items-center gap-2 text-slate-700">
            <input type="checkbox" className="h-4 w-4 rounded border-slate-300" checked={mine} onChange={(e) => setParam('mine', e.target.checked ? 'true' : '')} />
            Only my announcements
          </label>
        )}
        {filtersActive && (
          <button type="button" className="font-medium text-navy-700 hover:underline" onClick={() => { setSearch(''); setParams({}, { replace: true }); }}>
            Clear filters
          </button>
        )}
        {list.meta && <span className="ml-auto text-slate-500">{list.meta.total} result{list.meta.total === 1 ? '' : 's'}</span>}
      </div>

      {list.loading && <LoadingState label="Loading announcements…" />}
      {list.error && <ErrorState error={list.error} onRetry={list.reload} />}
      {list.data?.length === 0 && (
        <EmptyState
          icon={Megaphone}
          title={filtersActive ? 'No announcements match these filters' : 'No announcements yet'}
          description={filtersActive ? 'Try a different search, status or category.' : canCreate ? 'Create your first announcement to get started.' : 'Published announcements will appear here.'}
        >
          {canCreate && !filtersActive && (
            <Link to="/announcements/new" className="rounded-lg bg-navy-900 px-4 py-2 text-sm font-medium text-white">New announcement</Link>
          )}
        </EmptyState>
      )}

      {list.data?.length > 0 && (
        <ul className="space-y-3">
          {list.data.map((a) => (
            <li key={a._id}>
              <Link
                to={`/announcements/${a._id}`}
                className={`block rounded-2xl bg-white p-4 shadow-sm ring-1 transition hover:ring-navy-200 ${a.isEmergency ? 'ring-red-300' : 'ring-slate-200/70'}`}
              >
                <div className="flex items-start gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <AnnouncementStatusBadge status={a.status} />
                      <CategoryBadge category={a.category} />
                      <PriorityBadge priority={a.priority} />
                    </div>
                    <p className="mt-1.5 truncate font-semibold text-slate-900">{a.title}</p>
                    <p className="line-clamp-2 text-sm text-slate-600">{a.content?.text}</p>
                    <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500">
                      <span className="inline-flex items-center gap-1"><CalendarClock className="h-3.5 w-3.5" aria-hidden />{formatWindow(a.startAt, a.endAt)}</span>
                      <span className="inline-flex items-center gap-1"><Monitor className="h-3.5 w-3.5" aria-hidden />{a.targetScreens?.length ? a.targetScreens.map((s) => s.name).join(', ') : 'No screens'}</span>
                      <span className="inline-flex items-center gap-1"><User className="h-3.5 w-3.5" aria-hidden />{a.createdBy?.name} · {timeAgo(a.updatedAt)}</span>
                    </div>
                  </div>
                  <ChevronRight className="mt-1 h-4 w-4 shrink-0 text-slate-300" aria-hidden />
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}

      {list.meta && list.meta.totalPages > 1 && (
        <nav className="flex items-center justify-center gap-3 text-sm" aria-label="Pagination">
          <Button variant="secondary" disabled={page <= 1} onClick={() => setParam('page', String(page - 1))}>Previous</Button>
          <span className="text-slate-500">Page {list.meta.page} of {list.meta.totalPages}</span>
          <Button variant="secondary" disabled={page >= list.meta.totalPages} onClick={() => setParam('page', String(page + 1))}>Next</Button>
        </nav>
      )}
    </div>
  );
}
```

### `frontend/src/pages/announcements/AnnouncementDetailsPage.jsx`

**Purpose:** UPDATED. Publish to screens and Open in Studio.

```jsx
import { ArrowLeft, ClipboardCheck, Clock, Monitor, Palette, Pencil, Send, ShieldCheck, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { announcementsApi } from '../../api/endpoints.js';
import { PERM, roleLabel } from '../../auth/permissions.js';
import { useAuth } from '../../auth/useAuth.js';
import { AnnouncementStatusBadge, CategoryBadge, PriorityBadge } from '../../components/announcements/AnnouncementBadges.jsx';
import LedPreview from '../../components/announcements/LedPreview.jsx';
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
          {actions.canEdit && (
            <Link to={`/studio?id=${a._id}`} className="inline-flex items-center gap-1.5 rounded-lg bg-white px-4 py-2.5 text-sm font-medium text-slate-700 ring-1 ring-slate-200 hover:bg-slate-50">
              <Palette className="h-4 w-4" aria-hidden /> Open in Studio
            </Link>
          )}
          {actions.canEdit && (
            <Link to={`/announcements/${a._id}/edit`} className="inline-flex items-center gap-1.5 rounded-lg bg-white px-4 py-2.5 text-sm font-medium text-slate-700 ring-1 ring-slate-200 hover:bg-slate-50">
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

### `frontend/src/pages/announcements/AnnouncementFormPage.jsx`

**Purpose:** UPDATED. Image/video announcements open in the Studio.

```jsx
import { ArrowLeft, Save, Send } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom';
import { announcementsApi, screensApi } from '../../api/endpoints.js';
import { PERM } from '../../auth/permissions.js';
import { useAuth } from '../../auth/useAuth.js';
import LedPreview from '../../components/announcements/LedPreview.jsx';
import { Card } from '../../components/ui/Card.jsx';
import { Button, Field, Notice, SelectInput, TextInput, fieldErrors } from '../../components/ui/Form.jsx';
import { ErrorState, LoadingState } from '../../components/ui/States.jsx';
import { useToast } from '../../components/ui/ToastContext.js';
import { useApi } from '../../hooks/useApi.js';
import { CATEGORIES, PRIORITIES } from '../../utils/announcementMeta.js';
import { COLLEGE_TZ, collegeInputFromNow, isBefore, toCollegeInput } from '../../utils/datetime.js';

const HEX = /^#(?:[0-9a-fA-F]{3}){1,2}$/;

const EMPTY = {
  title: '',
  message: '',
  description: '',
  category: 'general',
  priority: 'normal',
  displayType: 'scrolling_text',
  targetScreens: [],
  startAt: '',
  endAt: '',
  textColor: '#FFD400',
  backgroundColor: '#000000',
  fontSizePx: 40,
  durationSeconds: 30,
  scrollSpeed: 5,
  staticEffect: 'none',
};

function fromAnnouncement(a) {
  const d = a.displaySettings || {};
  return {
    title: a.title,
    message: a.content?.text || '',
    description: a.description || '',
    category: a.category,
    priority: a.priority === 'emergency' ? 'high' : a.priority,
    displayType: a.contentType === 'static_text' ? 'static_text' : 'scrolling_text',
    targetScreens: (a.targetScreens || []).map((s) => s._id),
    startAt: toCollegeInput(a.startAt, a.timezone || COLLEGE_TZ),
    endAt: toCollegeInput(a.endAt, a.timezone || COLLEGE_TZ),
    textColor: d.textColor || EMPTY.textColor,
    backgroundColor: d.backgroundColor || EMPTY.backgroundColor,
    fontSizePx: d.fontSizePx || EMPTY.fontSizePx,
    durationSeconds: d.durationSeconds || EMPTY.durationSeconds,
    scrollSpeed: d.scrollSpeed || EMPTY.scrollSpeed,
    staticEffect: ['fade', 'blink'].includes(d.animation) ? d.animation : 'none',
  };
}

/** Form state → API body (dates are wall-clock in the college timezone). */
function toBody(f) {
  return {
    title: f.title.trim(),
    description: f.description.trim(),
    category: f.category,
    ...(f.category === 'emergency' ? {} : { priority: f.priority }),
    contentType: f.displayType,
    content: { text: f.message.trim() },
    targetScreens: f.targetScreens,
    startAt: f.startAt || null,
    endAt: f.endAt || null,
    displaySettings: {
      textColor: f.textColor,
      backgroundColor: f.backgroundColor,
      fontSizePx: Number(f.fontSizePx),
      durationSeconds: Number(f.durationSeconds),
      scrollSpeed: Number(f.scrollSpeed),
      animation: f.displayType === 'scrolling_text' ? 'scroll_left' : f.staticEffect,
    },
  };
}

// Server field names → form field names
const FIELD_MAP = {
  'content.text': 'message',
  contentType: 'displayType',
  'displaySettings.textColor': 'textColor',
  'displaySettings.backgroundColor': 'backgroundColor',
  'displaySettings.fontSizePx': 'fontSizePx',
  'displaySettings.durationSeconds': 'durationSeconds',
  'displaySettings.scrollSpeed': 'scrollSpeed',
};
function mapServerErrors(err) {
  const out = {};
  for (const [k, v] of Object.entries(fieldErrors(err))) out[FIELD_MAP[k] || k.split('.')[0]] = v;
  return out;
}

function validate(f, { forSubmit }) {
  const e = {};
  if (f.title.trim().length < 3) e.title = 'Title must be at least 3 characters';
  else if (f.title.trim().length > 150) e.title = 'Title must be at most 150 characters';
  if (!f.message.trim()) e.message = 'Message is required';
  else if (f.message.length > 1000) e.message = 'Message must be at most 1000 characters';
  if (f.description.length > 2000) e.description = 'At most 2000 characters';
  if (!HEX.test(f.textColor)) e.textColor = 'Invalid colour';
  if (!HEX.test(f.backgroundColor)) e.backgroundColor = 'Invalid colour';
  if (f.textColor.toLowerCase() === f.backgroundColor.toLowerCase()) e.textColor = 'Text and background colours are identical';
  const fs = Number(f.fontSizePx);
  if (!Number.isInteger(fs) || fs < 8 || fs > 400) e.fontSizePx = 'Font size must be 8–400 px';
  const dur = Number(f.durationSeconds);
  if (!Number.isInteger(dur) || dur < 3 || dur > 3600) e.durationSeconds = 'Duration must be 3–3600 seconds';
  if (f.startAt && f.endAt && !isBefore(f.startAt, f.endAt)) e.endAt = 'End must be after start';
  if (forSubmit) {
    if (!f.targetScreens.length) e.targetScreens = 'Choose at least one LED screen';
    if (!f.startAt) e.startAt = 'Start date and time are required to submit';
    if (!f.endAt) e.endAt = e.endAt || 'End date and time are required to submit';
    else if (f.endAt <= toCollegeInput(new Date())) e.endAt = 'End time must be in the future';
  }
  return e;
}

export default function AnnouncementFormPage() {
  const { id } = useParams();
  const isEdit = Boolean(id);
  const navigate = useNavigate();
  const toast = useToast();
  const { can } = useAuth();

  const canNormal = can(PERM.ANN_CREATE);
  const canEmergency = can(PERM.EMERGENCY_CREATE);
  const categories = CATEGORIES.filter((c) => (c.value === 'emergency' ? canEmergency : canNormal));

  const screens = useApi((opts) => screensApi.list({ assignable: 'true', limit: 100 }, opts), []);
  const existing = useApi((opts) => (isEdit ? announcementsApi.get(id, opts) : Promise.resolve({ data: null })), [id]);

  const [form, setForm] = useState(null);
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState('');

  // Initialise once data is ready
  useEffect(() => {
    if (form) return;
    if (isEdit && existing.data) setForm(fromAnnouncement(existing.data));
    if (!isEdit) {
      setForm({
        ...EMPTY,
        category: canNormal ? 'general' : 'emergency',
        startAt: collegeInputFromNow(1),
        endAt: collegeInputFromNow(25),
      });
    }
  }, [isEdit, existing.data, form, canNormal]);

  const set = (key) => (e) => {
    const value = e.target.type === 'checkbox' ? e.target.checked : e.target.value;
    setForm((f) => ({ ...f, [key]: value }));
    setErrors((er) => ({ ...er, [key]: undefined }));
  };

  const toggleScreen = (sid) => {
    setForm((f) => ({ ...f, targetScreens: f.targetScreens.includes(sid) ? f.targetScreens.filter((x) => x !== sid) : [...f.targetScreens, sid] }));
    setErrors((er) => ({ ...er, targetScreens: undefined }));
  };

  const selectedScreens = useMemo(
    () => (screens.data || []).filter((s) => form?.targetScreens.includes(s._id)),
    [screens.data, form?.targetScreens],
  );

  const previewItem = useMemo(() => {
    if (!form) return null;
    const b = toBody(form);
    return { title: b.title, contentType: b.contentType, content: { text: b.content.text || 'Your message appears here' }, displaySettings: b.displaySettings };
  }, [form]);

  if (existing.loading || (isEdit && !form && !existing.error)) return <LoadingState label="Loading announcement…" />;
  if (existing.error) return <ErrorState error={existing.error} onRetry={existing.reload} />;
  if (isEdit && existing.data && !existing.data.actions?.canEdit) {
    return (
      <div className="space-y-4">
        <Notice type="error">
          This announcement is {existing.data.status} and can no longer be edited{existing.data.actions?.isOwner ? '' : ' by you'}.
        </Notice>
        <Link to={`/announcements/${id}`} className="text-sm font-medium text-navy-700 hover:underline">Back to announcement</Link>
      </div>
    );
  }
  // Image/video announcements (Phase 5) are edited in the Preview Studio, which supports media.
  if (isEdit && existing.data && ['image', 'video'].includes(existing.data.contentType)) return <Navigate to={`/studio?id=${id}`} replace />;
  if (!form) return <LoadingState />;

  const save = async (andSubmit) => {
    setFormError('');
    const errs = validate(form, { forSubmit: andSubmit });
    setErrors(errs);
    if (Object.keys(errs).length) {
      setFormError('Please correct the highlighted fields.');
      return;
    }
    setBusy(andSubmit ? 'submit' : 'save');
    let saved = null;
    try {
      const body = toBody(form);
      saved = isEdit ? (await announcementsApi.update(id, body)).data : (await announcementsApi.create(body)).data;
      if (andSubmit) {
        await announcementsApi.submit(saved._id);
        toast.success('Submitted for approval. The Principal has been notified.');
      } else {
        toast.success(isEdit ? 'Changes saved.' : 'Draft saved.');
      }
      navigate(`/announcements/${saved._id}`, { replace: true });
    } catch (err) {
      setErrors(mapServerErrors(err));
      if (saved && andSubmit) {
        // Saved, but submission failed (e.g. incomplete): continue editing the saved draft.
        toast.error('Draft saved, but it could not be submitted yet.');
        if (!isEdit) navigate(`/announcements/${saved._id}/edit`, { replace: true });
      }
      setFormError(err.message || 'Something went wrong');
    } finally {
      setBusy('');
    }
  };

  const err = (k) => errors[k];

  return (
    <div className="space-y-4 pb-20 md:pb-0">
      <Link to={isEdit ? `/announcements/${id}` : '/announcements'} className="inline-flex items-center gap-1 text-sm font-medium text-navy-700 hover:underline">
        <ArrowLeft className="h-4 w-4" aria-hidden /> {isEdit ? 'Back to announcement' : 'All announcements'}
      </Link>
      <div>
        <h1 className="text-xl font-bold text-slate-900 sm:text-2xl">{isEdit ? 'Edit announcement' : 'New announcement'}</h1>
        {isEdit && existing.data?.status === 'rejected' && (
          <p className="mt-1 text-sm text-red-700">Rejected: {existing.data.rejectionReason}. Saving turns it back into a draft.</p>
        )}
      </div>

      <Notice type="error" onClose={formError ? () => setFormError('') : undefined}>{formError}</Notice>

      <form onSubmit={(e) => { e.preventDefault(); save(false); }} noValidate className="grid gap-4 lg:grid-cols-5">
        <div className="space-y-4 lg:col-span-3">
          <Card title="Content">
            <div className="space-y-3">
              <Field label="Title" htmlFor="a-title" error={err('title')} hint={`${form.title.length}/150`}>
                <TextInput id="a-title" maxLength={150} value={form.title} onChange={set('title')} error={err('title')} placeholder="e.g. Mid-semester examinations" />
              </Field>
              <Field label="Message shown on the LED screen" htmlFor="a-msg" error={err('message')} hint={`${form.message.length}/1000`}>
                <textarea
                  id="a-msg"
                  rows={3}
                  maxLength={1000}
                  value={form.message}
                  onChange={set('message')}
                  aria-invalid={Boolean(err('message'))}
                  className={`w-full rounded-lg border bg-white px-3 py-2.5 text-sm outline-none focus:ring-2 ${err('message') ? 'border-red-300 focus:ring-red-100' : 'border-slate-200 focus:border-navy-500 focus:ring-navy-100'}`}
                  placeholder="Mid-semester exams begin Monday 9:30 AM. Check the notice board for your hall."
                />
              </Field>
              <Field label="Additional details for approvers (optional, not displayed)" htmlFor="a-desc" error={err('description')}>
                <textarea id="a-desc" rows={2} maxLength={2000} value={form.description} onChange={set('description')} className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-navy-500 focus:ring-2 focus:ring-navy-100" />
              </Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Category" htmlFor="a-cat" error={err('category')}>
                  <SelectInput id="a-cat" value={form.category} onChange={set('category')} error={err('category')}>
                    {categories.map((c) => (
                      <option key={c.value} value={c.value}>{c.label}</option>
                    ))}
                  </SelectInput>
                </Field>
                <Field label="Priority" htmlFor="a-pri" error={err('priority')} hint={form.category === 'emergency' ? 'Emergency alerts always use emergency priority' : undefined}>
                  <SelectInput id="a-pri" value={form.category === 'emergency' ? 'high' : form.priority} onChange={set('priority')} disabled={form.category === 'emergency'}>
                    {PRIORITIES.map((p) => (
                      <option key={p.value} value={p.value}>{p.label}</option>
                    ))}
                  </SelectInput>
                </Field>
              </div>
            </div>
          </Card>

          <Card title="Target LED screens">
            {screens.loading && <LoadingState label="Loading screens…" />}
            {screens.error && <ErrorState error={screens.error} onRetry={screens.reload} />}
            {screens.data?.length === 0 && (
              <p className="text-sm text-slate-500">No screens are assigned to your department. Ask the administrator to assign one.</p>
            )}
            {screens.data?.length > 0 && (
              <fieldset>
                <legend className="sr-only">Target screens</legend>
                <div className="grid gap-2 sm:grid-cols-2">
                  {screens.data.map((s) => {
                    const on = form.targetScreens.includes(s._id);
                    return (
                      <label key={s._id} className={`flex cursor-pointer items-start gap-2 rounded-xl p-3 text-sm ring-1 ${on ? 'bg-navy-50 ring-navy-300' : 'bg-white ring-slate-200'}`}>
                        <input type="checkbox" className="mt-0.5 h-4 w-4 rounded border-slate-300" checked={on} onChange={() => toggleScreen(s._id)} />
                        <span>
                          <span className="block font-medium text-slate-800">{s.name}</span>
                          <span className="block text-xs text-slate-500">
                            {s.building || 'No building'} · {s.dimensions?.widthPx}×{s.dimensions?.heightPx}px{s.isDemo ? ' · demo (simulated)' : ''}
                          </span>
                        </span>
                      </label>
                    );
                  })}
                </div>
              </fieldset>
            )}
            {err('targetScreens') && <p className="mt-2 text-xs font-medium text-red-600" role="alert">{err('targetScreens')}</p>}
          </Card>

          <Card title={`Schedule (college time, ${COLLEGE_TZ})`}>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Start date and time" htmlFor="a-start" error={err('startAt')}>
                <TextInput id="a-start" type="datetime-local" value={form.startAt} onChange={set('startAt')} error={err('startAt')} />
              </Field>
              <Field label="End date and time" htmlFor="a-end" error={err('endAt')}>
                <TextInput id="a-end" type="datetime-local" min={form.startAt || undefined} value={form.endAt} onChange={set('endAt')} error={err('endAt')} />
              </Field>
            </div>
            <p className="mt-2 text-xs text-slate-500">Drafts can be saved without a schedule. Start, end and at least one screen are required to submit.</p>
          </Card>

          <Card title="Display">
            <div className="space-y-3">
              <fieldset>
                <legend className="mb-1 text-sm font-medium text-slate-700">Display type</legend>
                <div className="grid grid-cols-2 gap-2">
                  {[
                    ['scrolling_text', 'Scrolling text'],
                    ['static_text', 'Static text'],
                  ].map(([v, label]) => (
                    <label key={v} className={`flex cursor-pointer items-center gap-2 rounded-lg p-3 text-sm ring-1 ${form.displayType === v ? 'bg-navy-50 ring-navy-300' : 'ring-slate-200'}`}>
                      <input type="radio" name="displayType" value={v} checked={form.displayType === v} onChange={set('displayType')} />
                      {label}
                    </label>
                  ))}
                </div>
              </fieldset>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Text colour" htmlFor="a-tc" error={err('textColor')}>
                  <div className="flex gap-2">
                    <input id="a-tc" type="color" value={form.textColor} onChange={set('textColor')} className="h-10 w-12 shrink-0 rounded border border-slate-200" />
                    <TextInput aria-label="Text colour hex" value={form.textColor} onChange={set('textColor')} error={err('textColor')} maxLength={7} />
                  </div>
                </Field>
                <Field label="Background colour" htmlFor="a-bg" error={err('backgroundColor')}>
                  <div className="flex gap-2">
                    <input id="a-bg" type="color" value={form.backgroundColor} onChange={set('backgroundColor')} className="h-10 w-12 shrink-0 rounded border border-slate-200" />
                    <TextInput aria-label="Background colour hex" value={form.backgroundColor} onChange={set('backgroundColor')} error={err('backgroundColor')} maxLength={7} />
                  </div>
                </Field>
              </div>
              <Field label={`Font size: ${form.fontSizePx}px`} htmlFor="a-fs" error={err('fontSizePx')}>
                <input id="a-fs" type="range" min={8} max={200} value={form.fontSizePx} onChange={set('fontSizePx')} />
              </Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Display duration (seconds)" htmlFor="a-dur" error={err('durationSeconds')} hint="Time on screen per rotation">
                  <TextInput id="a-dur" type="number" inputMode="numeric" min={3} max={3600} value={form.durationSeconds} onChange={set('durationSeconds')} error={err('durationSeconds')} />
                </Field>
                {form.displayType === 'scrolling_text' ? (
                  <Field label={`Scroll speed: ${form.scrollSpeed}`} htmlFor="a-sp">
                    <input id="a-sp" type="range" min={1} max={10} value={form.scrollSpeed} onChange={set('scrollSpeed')} className="mt-3" />
                  </Field>
                ) : (
                  <Field label="Effect" htmlFor="a-fx">
                    <SelectInput id="a-fx" value={form.staticEffect} onChange={set('staticEffect')}>
                      <option value="none">None</option>
                      <option value="fade">Fade</option>
                      <option value="blink">Blink</option>
                    </SelectInput>
                  </Field>
                )}
              </div>
            </div>
          </Card>
        </div>

        <div className="lg:col-span-2">
          <div className="space-y-4 lg:sticky lg:top-4">
            <Card title="LED preview">
              <LedPreview item={previewItem} screens={selectedScreens} />
            </Card>

            {/* Actions: sticky bar on phones, inline on desktop */}
            <div className="pb-safe fixed inset-x-0 bottom-16 z-20 flex gap-2 border-t border-slate-200 bg-white p-3 md:static md:border-0 md:bg-transparent md:p-0">
              <Button type="submit" variant="secondary" loading={busy === 'save'} disabled={Boolean(busy)} className="flex-1">
                <Save className="h-4 w-4" aria-hidden /> Save draft
              </Button>
              <Button type="button" loading={busy === 'submit'} disabled={Boolean(busy)} onClick={() => save(true)} className="flex-1">
                <Send className="h-4 w-4" aria-hidden /> Save &amp; submit
              </Button>
            </div>
          </div>
        </div>
      </form>
    </div>
  );
}
```

---

## Verification and docs

### `verify-phase5.ps1`

**Purpose:** NEW. PowerShell verification (optional npm test + live checks).

```powershell
# Phase 5 check: LED screen & display management engine (simulated displays, publishing,
# delivery states, gateway path, media) against the RUNNING backend.
# Prerequisites: MongoDB running; in backend/: `npm install`, `npm run migrate:phase5`,
# `npm run seed`, `npm run seed:demo-users`; backend running (`npm run dev`).
# Run from the project root:
#   powershell -ExecutionPolicy Bypass -File .\verify-phase5.ps1
#   powershell -ExecutionPolicy Bypass -File .\verify-phase5.ps1 -RunUnitTests   # also runs `npm test`
#
# The live part simulates display pages and a gateway agent with socket.io-client
# (backend/scripts/verify-phase5-live.js). It never contacts physical LED hardware.

param(
    [string]$Api = 'http://localhost:5000/api',
    [string]$AdminEmail = 'admin@college.local',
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

Write-Host "`nPhase 5 verification" -ForegroundColor Cyan

if (-not (Test-Path (Join-Path $backend 'node_modules\socket.io-client'))) {
    Write-Host "backend\node_modules is missing socket.io-client. Run: cd backend; npm install" -ForegroundColor Red
    exit 1
}

$unitExit = 0
if ($RunUnitTests) {
    Write-Host "`nA. Automated test suite (in-memory MongoDB, real HTTP + Socket.IO)" -ForegroundColor Cyan
    Push-Location $backend
    try { npm test; $unitExit = $LASTEXITCODE } finally { Pop-Location }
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
$adminPw = Read-Secret "Password for $AdminEmail (press Enter to skip the gateway checks)"

# Secrets go to the child process environment only, never to disk or the command line.
$env:VERIFY_API = $Api
$env:SEED_DEMO_PASSWORD = $demoPw
$env:VERIFY_ADMIN_EMAIL = $AdminEmail
$env:VERIFY_ADMIN_PASSWORD = $adminPw
Push-Location $backend
try {
    node scripts/verify-phase5-live.js
    $liveExit = $LASTEXITCODE
} finally {
    Pop-Location
    Remove-Item Env:SEED_DEMO_PASSWORD, Env:VERIFY_ADMIN_PASSWORD -ErrorAction SilentlyContinue
}

Write-Host "`nC. Manual browser checks (simulation only)" -ForegroundColor Cyan
Write-Host "  1. Open http://localhost:5173/display/main-gate, /display/cse and /display/auditorium in three tabs."
Write-Host "  2. Sign in as operator@college.local -> LED Screens: the three show Online with '1 open'."
Write-Host "  3. Publish an approved announcement to all three (Publish to Screens): the tabs change within a second;"
Write-Host "     delivery rows show 'Display confirmed (simulated)'."
Write-Host "  4. Stop the backend: tabs show 'Connection lost - showing last content'. Start it: they reconnect by themselves."
Write-Host "  5. Close /display/cse and publish to CSE again: the row shows 'Unknown (simulated)', never 'confirmed'."

if ($liveExit -ne 0 -or $unitExit -ne 0) { Write-Host "`nPhase 5 verification FAILED" -ForegroundColor Red; exit 1 }
Write-Host "`nPhase 5 verification passed" -ForegroundColor Green
```

### `docs/PHASE5.md`

**Purpose:** NEW. Rules, delivery states, changes, install, tests, expected results.

````markdown
# Phase 5: LED Screen and Display Management Engine

Phase 5 adds the complete **simulated** LED display system:
- screen registration with full panel, controller and gateway details
- a display engine for scrolling and static text, images, videos, fonts, templates, logo and transitions
- live display pages per screen (`/display/main-gate`, `/display/cse`, `/display/auditorium`) over Socket.IO
- a publishing pipeline: approved announcement → operator → publishing service → gateway → controller adapter → acknowledgement-based delivery states
- the LED Screen dashboard, Screen Registration, Screen Details, Display Preview Studio, Multiple Screen Control, Display History and Screen Monitoring pages

All Phase 1–4 features are unchanged. **No physical hardware is contacted in this phase.** The hardware path ends at the gateway protocol. A physical gateway agent with *verified* controller adapters is planned for Phase 8.

## 1. Honesty rules and where they are enforced

| Rule | Enforced in |
|---|---|
| Hardware APIs and controller commands are never invented | `services/controllerAdapter.js` has only two adapters: `SimulatedControllerAdapter` (browser pages) and `GatewayRelayAdapter` (forwards to a gateway using **this platform's own** protocol). The dev gateway agent answers `NO_ADAPTER` |
| A backend 200 OK is never reported as "displayed" | `publish` returns per-screen delivery rows. Each state is set only from evidence: a display page ack, a gateway ack, or a gateway `gateway:delivery` report (`ledService.applyDeliveryState`, forward-only and atomic) |
| A simulated preview is never reported as a physical LED update | Simulated deliveries are stored with `isSimulated: true` and labelled "… (simulated)" (`displayPolicy.deliveryLabel`). The confirmation detail reads "Rendered in N browser simulator(s) — not a physical LED". Display pages always show a SIMULATION badge |
| Hardware is never shown as connected without verification | A hardware screen is `unknown` until its gateway reports heartbeats. A gateway is `online` only while its authenticated socket is connected (`gatewayService.gatewayStatus`) |
| No display page open → no confirmation | `SimulatedControllerAdapter` returns **Unknown** when zero pages are connected, and **Failed** when a page rejects the item |
| Gateway drops mid-delivery → Unknown | On gateway disconnect, deliveries stuck in `gateway_received`/`accepted_by_controller` become `unknown` ("Gateway disconnected before confirming delivery") |

## 2. Security rules

| Rule | Enforced in |
|---|---|
| Only Super Admin registers or edits screens and gateways | `screens:manage` on `POST/PUT /api/screens`, `/display-key`, `/api/gateways` (write) |
| Only LED Operators (and Super Admin) publish, retry and remove | `announcements:publish` + `publishDenial` (Phase 4 policy) |
| Only approved announcements are displayed | `publishDenial` (409 `NOT_APPROVED` / `REJECTED_NOT_PUBLISHABLE` / `EXPIRED`). Display pages read only `DisplayContent` snapshots created by a successful publish |
| Only screens the Principal approved | `publishTargetsDenial` → 409 `SCREEN_NOT_APPROVED`. Maintenance/disabled screens → 409 `SCREEN_UNAVAILABLE` |
| Gateway authentication | Per-gateway API key (`gk_…`), shown **once**, stored as SHA-256. Timing-safe compare. Rotating it disconnects old sessions. A gateway may report only on deliveries routed through it |
| Display pages can be locked | Optional per-screen display key (`dk_…`, shown once, hashed). Without it, a page sees only approved, published content |
| Uploaded media is validated | Type detected from the **file bytes** (PNG/JPEG/GIF/WebP/MP4/WebM). A renamed EXE → 415. Size limits: image 10 MB, video 50 MB. Random stored names. Served with `nosniff` and a sandbox CSP. Access via short-lived HMAC-signed URLs; public only while the file is on an active display (or is the campus logo) |
| Publishing audit logs | Every publish, denied publish, retry, removal, registration, key issue/rotation and branding change → `AuditLog`. `PublishingLog` keeps an append-only `stateHistory`. There are no update/delete routes for history |
| No hardcoded secrets | New settings come from `.env` (`UPLOAD_DIR`, `MEDIA_URL_TTL_SECONDS`, `DISPLAY_ACK_TIMEOUT_MS`, `GATEWAY_ACK_TIMEOUT_MS`). The media signing key is derived from `JWT_SECRET` |
| Backend validation | Strict zod schemas for every body/query. The UI only hides what the server would refuse anyway |

## 3. Delivery states

```
queued ──► gateway_received ──► accepted_by_controller ──► display_confirmed
   │              │                       │
   └──────────────┴───────────────────────┴──► failed | unknown
```

| State | Label | Set when |
|---|---|---|
| `queued` | Queued | Publish accepted, delivery not attempted yet |
| `gateway_received` | Gateway received | Simulated: in-process gateway took the job. Hardware: gateway acked `{ received: true }` |
| `accepted_by_controller` | Controller accepted | Simulated: ≥1 display page accepted the item. Hardware: gateway reported it |
| `display_confirmed` | Display confirmed | Simulated: ≥1 page rendered it (media pre-loaded). Hardware: only if the gateway reports it **and** the controller supports confirmation |
| `failed` | Failed | Gateway offline/disabled/timeout, `NO_ADAPTER`, page rejected it |
| `unknown` | Unknown | No page open, gateway went silent or disconnected mid-delivery |

Simulated rows add "(simulated)" to every label. `failed` and `unknown` can be retried, which records a new attempt and keeps the old history.

## 4. What changed

### Backend: new files
| File | Purpose |
|---|---|
| `src/models/DisplayContent.js` | Approved content snapshot per screen (what display pages show) |
| `src/services/displayPolicy.js` | Pure rules: playlist (window, emergency override, priority), delivery transitions and labels, target checks, media sniffing, slugs, template presets |
| `src/services/displayService.js` | `/display` Socket.IO namespace, display feed, push with acknowledgements, branding, display keys |
| `src/services/gatewayService.js` | `/gateway` namespace, gateway registration and keys, heartbeats, delivery reports, disconnect handling |
| `src/services/controllerAdapter.js` | Adapter interface + simulated and gateway-relay adapters |
| `src/services/ledService.js` | Publishing pipeline, atomic state machine, retry, removal, history, schedule activation |
| `src/services/mediaService.js` | Upload validation, storage, signed URLs, access rules |
| `src/controllers/screenController.js`, `src/controllers/displayController.js` | HTTP handlers |
| `src/routes/screenRoutes.js`, `displayRoutes.js`, `gatewayRoutes.js`, `mediaRoutes.js`, `referenceRoutes.js` | Routes |
| `src/validation/screenSchemas.js` | Screen, publish, deliveries, branding and gateway schemas |
| `src/socket/realtime.js` | Starts `/`, `/display` and `/gateway` namespaces |
| `scripts/migrate-phase5.js` | Idempotent migration (slugs, new fields, state rename, indexes) |
| `scripts/gateway-agent-dev.js` | Development gateway agent. Connects, heartbeats, and honestly answers `NO_ADAPTER` |
| `scripts/verify-phase5-live.js` | Live end-to-end check (used by `verify-phase5.ps1`) |
| `tests/display.test.js`, `tests/displayPolicy.test.js` | 37 integration tests (real HTTP + Socket.IO + in-memory MongoDB) and 19 pure tests |

### Backend: changed files
`models/Screen.js` (slug, screen type, orientation, display status, pixel pitch, connection type, display key, disconnect/update times), `models/PublishingLog.js`, `models/Gateway.js`, `models/Media.js`, `models/Campus.js` (display name, logo), `models/Announcement.js` (template, new display settings), `config/constants.js` (`sent_to_gateway` renamed to `gateway_received`, new enums), `config/env.js`, `validation/announcementSchemas.js` (image/video content), `services/announcementService.js`, `services/screenStatus.js`, `services/expiryJob.js` (also activates schedules), `socket/index.js`, `routes/index.js`, `server.js`, `scripts/seed.js`, `utils/sanitize.js`, `tests/announcements.test.js`.

The deleted file `controllers/screens.controller.js` has been replaced by `controllers/screenController.js`. Every Phase 1 screen endpoint still exists.

### Frontend: new files
| File | Purpose |
|---|---|
| `src/pages/display/LiveDisplayPage.jsx` | Full-screen live display `/display/:slug` (also serves the old `/simulator/:id` links) |
| `src/components/led/DisplayEngine.jsx` | Plays a playlist: schedule windows on the server clock, emergency override, rotation by duration, transitions |
| `src/components/led/DeliveryBadge.jsx` | Delivery state badge |
| `src/display/displayMeta.js` | Fonts, templates, transitions, screen types, delivery labels |
| `src/realtime/socketUrl.js` | Shared Socket.IO URL + media URL helper |
| `src/pages/screens/ScreenFormPage.jsx` | Screen Registration / edit |
| `src/pages/screens/PreviewStudioPage.jsx` | Display Preview Studio |
| `src/pages/screens/ScreenControlPage.jsx` | Multiple Screen Control |
| `src/pages/screens/DisplayHistoryPage.jsx` | Display History |
| `src/pages/screens/ScreenMonitoringPage.jsx` | Screen Monitoring, gateways, branding |

### Frontend: changed files
`ScreensPage.jsx` (now the LED Screen Management dashboard), `ScreenDetailsPage.jsx`, `components/led/LedDisplay.jsx` (fonts, media, logo, templates), `index.css` (transitions), `api/endpoints.js`, `realtime/RealtimeProvider.jsx` (screen/delivery/gateway/emergency events), `App.jsx`, `AppLayout.jsx`, `SimulatorIndexPage.jsx`, and the announcement pages (Studio and Publish links). `pages/simulator/LedSimulatorPage.jsx` was replaced by `LiveDisplayPage.jsx`.

## 5. Live display pages

| URL | Notes |
|---|---|
| `/display/main-gate`, `/display/cse`, `/display/auditorium` | Seeded demo screens |
| `/display/<slug>?key=dk_…` | Screens that require a display key |

Each page:
1. Loads `GET /api/display/screens/:slug`.
2. Connects to Socket.IO namespace `/display` with `auth: { screen, key }`.
3. Receives `display:sync` (full state) and `display:content` (one new item, acked with `{ accepted, rendered }` after media pre-load).
4. Sends `display:heartbeat` every 30 s.
5. Evaluates start/end windows every second on the server's clock, so scheduled content starts and stops on time even without network.
6. Keeps showing the last content during an outage (also cached in `localStorage`), shows a red "Connection lost" badge, and reconnects automatically.
7. Keeps the panel's aspect ratio (letterboxed), shows a maintenance screen when the screen is in maintenance, and always shows the SIMULATION badge.

## 6. Install and run (Windows PowerShell)

```powershell
# Backend: no new runtime packages in Phase 5
cd backend
npm install
npm run migrate:phase5     # once per database (idempotent)
npm run seed               # refreshes the demo screens (main-gate / cse / auditorium)
npm run dev

# Frontend (second window)
cd frontend
npm install
npm run dev
```

Optional `.env` additions (defaults shown):
```
UPLOAD_DIR=uploads
MEDIA_URL_TTL_SECONDS=3600
DISPLAY_ACK_TIMEOUT_MS=4000
GATEWAY_ACK_TIMEOUT_MS=10000
```

Development gateway agent (proves the connection and honest `NO_ADAPTER` answer; touches no hardware):
```powershell
cd backend
$env:GATEWAY_ID='<id from Screen Monitoring>'; $env:GATEWAY_KEY='<key shown once>'
node scripts/gateway-agent-dev.js
```

## 7. Tests

```powershell
cd backend
npm test                                  # all suites (in-memory MongoDB)
node --test tests/display.test.js         # Phase 5 integration only
cd ..
powershell -ExecutionPolicy Bypass -File .\verify-phase5.ps1 -RunUnitTests
```

`tests/display.test.js` covers:
- multiple simulated screens
- live Socket.IO delivery with acks
- scrolling, static, image and video content
- emergency override
- screen disconnection (→ Unknown) and reconnection (sync + retry → confirmed)
- display keys
- gateway authentication, offline gateway (→ Failed), received → accepted → confirmed reported by the gateway, `NO_ADAPTER` (→ Failed) plus retry, and gateway disconnection mid-delivery (→ Unknown)
- cross-gateway reporting blocked
- unauthorized publishing (viewer/staff/no token, pending, rejected, unapproved screen, maintenance screen)
- media validation
- schedule activation and expiry
- history and monitoring

### Expected results

| Check | Expected |
|---|---|
| Publish to a screen with its page open | `display_confirmed`, label "Display confirmed (simulated)" |
| Publish with no page open | `unknown`, label "Unknown (simulated)". Never confirmed |
| Hardware screen, gateway not connected | `failed`, `GATEWAY_OFFLINE` |
| Hardware screen, dev agent connected | `failed`, `NO_ADAPTER` (no adapter exists yet, by design) |
| Viewer/Staff publish | 403 |
| Pending/rejected announcement | 409 `NOT_APPROVED` / `REJECTED_NOT_PUBLISHABLE` |
| Screen not approved for it | 409 `SCREEN_NOT_APPROVED` |
| `.exe` renamed `.png` | 415 `UNSUPPORTED_MEDIA` |

## 8. Known limits (by design for this phase)

- Physical LED controllers are **not** driven. That needs the controller brand/model, a documented vendor API/SDK, and a gateway adapter built against it (Phase 8).
- Media is stored on the backend's disk (`UPLOAD_DIR`). A production deployment needs persistent storage or object storage.
- Video checks verify the container signature, not the codec. A browser that can't play a codec reports `rendered: false` (delivery stays "Controller accepted").
````

### `docs/API.md`

**Purpose:** UPDATED. Screens, display, publishing, gateways, media, socket protocols.

````markdown
# API Reference (Phases 1–5)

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
````

### `README.md`

**Purpose:** UPDATED. Status and roadmap.

````markdown
# Smart Campus Communication & LED Automation Platform

> **One Mobile. Every Campus Screen. Instant Communication.**

A MERN-stack platform (React PWA + Node/Express + MongoDB) that lets authorised college staff publish announcements to the campus's **existing** LED screens through a hardware abstraction layer and an on-campus gateway.

**Current status: Phase 5 (LED screen & display management engine — simulated displays, publishing with acknowledgement-based delivery states, gateway protocol, media) implemented and waiting for your test run. See [docs/PHASE5.md](docs/PHASE5.md), [docs/PHASE4.md](docs/PHASE4.md), [docs/PHASE3.md](docs/PHASE3.md), [docs/PHASE2.md](docs/PHASE2.md) and [docs/API.md](docs/API.md). Verify with `.\verify-phase5.ps1 -RunUnitTests`.**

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
| 6 | Scheduling and calendar views |
| 7 | Emergency alert workflow and remaining media features |
| 8 | LED gateway agent and controller adapters |
| 9 | Analytics, monitoring, audit views |
| 10 | Test hardening, security review, deployment |
````
