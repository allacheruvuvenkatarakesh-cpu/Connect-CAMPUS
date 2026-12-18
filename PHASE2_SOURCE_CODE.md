# Smart Campus LED Platform — Phase 2 Source Code

Every file that is **new or changed** in Phase 2, with its exact path, its purpose and its complete source. Phase 1 files not listed here are unchanged (see PHASE1_SOURCE_CODE.md).

Install, migration, API and testing details are in `docs/PHASE2.md` and `docs/API.md` (both included in full below).

---

## Backend — configuration and models

### `backend/package.json`

**Purpose:** UPDATED. Adds cookie-parser and zod, plus the scripts seed:demo-users and migrate:phase2.

```json
{
  "name": "smart-campus-led-backend",
  "version": "0.2.0",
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
    "test": "node --test --test-concurrency=1"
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
    "supertest": "^7.1.1"
  }
}
```

### `backend/.env.example`

**Purpose:** UPDATED. JWT, refresh-token, cookie and brute-force settings; SEED_DEMO_PASSWORD.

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
```

### `backend/src/config/env.js`

**Purpose:** UPDATED. Loads and validates the auth/cookie settings. Refuses unsafe combinations (weak JWT_SECRET, SameSite=None without Secure, insecure cookies in production).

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

**Purpose:** UPDATED. Role faculty → staff, and human-readable role labels.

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

export const ANNOUNCEMENT_STATUS = Object.freeze({
  DRAFT: 'draft',
  PENDING_APPROVAL: 'pending_approval',
  APPROVED: 'approved',
  REJECTED: 'rejected',
  SCHEDULED: 'scheduled',
  PUBLISHED: 'published',
  EXPIRED: 'expired',
  ARCHIVED: 'archived',
});
export const ANNOUNCEMENT_STATUS_VALUES = Object.values(ANNOUNCEMENT_STATUS);

export const PRIORITIES = Object.freeze(['low', 'normal', 'high', 'emergency']);
// Numeric weight used for ordering (higher shows first)
export const PRIORITY_WEIGHT = Object.freeze({ low: 1, normal: 2, high: 3, emergency: 100 });

export const CONTENT_TYPES = Object.freeze(['scrolling_text', 'static_text', 'image', 'video']);
export const ANIMATIONS = Object.freeze(['none', 'scroll_left', 'scroll_right', 'fade', 'blink']);

// Publishing delivery states. A backend 200 OK is NOT physical display confirmation.
export const DELIVERY_STATES = Object.freeze({
  QUEUED: 'queued',
  SENT_TO_GATEWAY: 'sent_to_gateway',
  ACCEPTED_BY_CONTROLLER: 'accepted_by_controller',
  DISPLAY_CONFIRMED: 'display_confirmed',
  FAILED: 'failed',
  UNKNOWN: 'unknown',
});
export const DELIVERY_STATE_VALUES = Object.values(DELIVERY_STATES);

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

### `backend/src/config/permissions.js`

**Purpose:** NEW. The role → permission matrix that every route uses.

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
    P.SIMULATOR_VIEW,
    P.ANN_READ_PUBLISHED,
    P.ANN_READ_APPROVED,
    P.ANN_READ_ALL,
    P.ANN_APPROVE,
    P.EMERGENCY_CREATE,
    P.EMERGENCY_AUTHORIZE,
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
  ],

  [ROLES.LED_OPERATOR]: [
    P.DASHBOARD_READ,
    P.SCREENS_READ,
    P.SCREENS_MONITOR,
    P.SIMULATOR_VIEW,
    P.ANN_READ_PUBLISHED,
    P.ANN_READ_APPROVED,
    P.ANN_PUBLISH,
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

export function permissionsFor(role) {
  return SETS[role] ? [...SETS[role]].sort() : [];
}
```

### `backend/src/models/User.js`

**Purpose:** UPDATED. Adds mustChangePassword; the hashing guard now enforces bcrypt's 72-byte limit; exports BCRYPT_ROUNDS.

```javascript
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import { ROLE_VALUES, ROLES } from '../config/constants.js';
import { softDeletePlugin } from './plugins/softDelete.js';

const { Schema } = mongoose;
const BCRYPT_ROUNDS = 12;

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
    lastLoginAt: { type: Date, default: null },
    passwordChangedAt: { type: Date, default: null },
    // Incrementing this invalidates all existing sessions/refresh tokens (Phase 2).
    tokenVersion: { type: Number, default: 0 },
    passwordResetTokenHash: { type: String, select: false, default: null },
    passwordResetExpiresAt: { type: Date, select: false, default: null },
    failedLoginAttempts: { type: Number, default: 0, select: false },
    lockUntil: { type: Date, default: null, select: false },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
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

### `backend/src/models/RefreshToken.js`

**Purpose:** NEW. Hashed, rotating refresh tokens with session families and a TTL index.

```javascript
import mongoose from 'mongoose';

const { Schema } = mongoose;

/**
 * Refresh tokens are random opaque strings; only their SHA-256 hash is stored.
 * Every refresh rotates the token. All tokens descended from one login share a `family`:
 * if an already-rotated token is presented again (outside a short grace window) the whole
 * family is revoked, because that means the token was copied (reuse detection).
 */
const refreshTokenSchema = new Schema(
  {
    tokenHash: { type: String, required: true },
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    family: { type: String, required: true },
    expiresAt: { type: Date, required: true },
    revokedAt: { type: Date, default: null },
    revokedReason: {
      type: String,
      enum: [null, 'rotated', 'logout', 'logout_all', 'password_changed', 'reuse_detected', 'admin_action', 'user_disabled'],
      default: null,
    },
    replacedByHash: { type: String, default: null },
    createdByIp: { type: String, default: null },
    userAgent: { type: String, maxlength: 300, default: null },
  },
  { timestamps: true },
);

refreshTokenSchema.index({ tokenHash: 1 }, { unique: true });
refreshTokenSchema.index({ user: 1, revokedAt: 1 });
refreshTokenSchema.index({ family: 1 });
// MongoDB deletes documents automatically once expiresAt has passed.
refreshTokenSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const RefreshToken = mongoose.models.RefreshToken || mongoose.model('RefreshToken', refreshTokenSchema);
```

### `backend/src/models/index.js`

**Purpose:** UPDATED. Exports RefreshToken.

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
```

---

## Backend — services, middleware, validation

### `backend/src/services/tokenService.js`

**Purpose:** NEW. JWT sign/verify (HS256, issuer, audience); refresh-token issue, rotation, reuse detection and revocation; cookie options.

```javascript
import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { RefreshToken } from '../models/RefreshToken.js';
import { User } from '../models/User.js';
import { ApiError } from '../utils/ApiError.js';

export const REFRESH_COOKIE_NAME = 'scl_refresh';
const REFRESH_COOKIE_PATH = '/api/auth';

// ---------------------------------------------------------------- access tokens (JWT)

/**
 * Short-lived JWT. Claims: sub (user id), role (informational only — the server always
 * re-reads the role from the database), tv (token version for instant revocation), typ.
 */
export function signAccessToken(user) {
  return jwt.sign({ role: user.role, tv: user.tokenVersion ?? 0, typ: 'access' }, env.jwtSecret, {
    algorithm: 'HS256',
    expiresIn: env.jwtExpiresIn,
    issuer: env.jwtIssuer,
    audience: env.jwtAudience,
    subject: String(user._id),
  });
}

/** Throws jsonwebtoken errors (TokenExpiredError, JsonWebTokenError) on any problem. */
export function verifyAccessToken(token) {
  const payload = jwt.verify(token, env.jwtSecret, {
    algorithms: ['HS256'], // never accept "none" or asymmetric-algorithm confusion
    issuer: env.jwtIssuer,
    audience: env.jwtAudience,
  });
  if (payload.typ !== 'access' || typeof payload.sub !== 'string') {
    throw new jwt.JsonWebTokenError('Invalid token type');
  }
  return payload;
}

export function accessTokenExpiresIn(token) {
  const { exp, iat } = jwt.decode(token);
  return exp - iat;
}

// ---------------------------------------------------------------- refresh tokens (opaque)

export const hashToken = (token) => crypto.createHash('sha256').update(token).digest('hex');

function newRawToken() {
  return crypto.randomBytes(48).toString('base64url');
}

export async function issueRefreshToken(user, { family, ip, userAgent } = {}) {
  const token = newRawToken();
  const doc = await RefreshToken.create({
    tokenHash: hashToken(token),
    user: user._id,
    family: family || crypto.randomUUID(),
    expiresAt: new Date(Date.now() + env.refreshTokenTtlDays * 24 * 60 * 60 * 1000),
    createdByIp: ip || null,
    userAgent: userAgent ? String(userAgent).slice(0, 300) : null,
  });
  return { token, doc };
}

/**
 * Validate and rotate a refresh token.
 * Returns { user, token } where token is the NEW raw refresh token, or null when the request
 * fell inside the multi-tab grace window (the browser already holds the newer cookie).
 */
export async function rotateRefreshToken(rawToken, { ip, userAgent } = {}) {
  if (!rawToken || typeof rawToken !== 'string' || rawToken.length > 200) {
    throw new ApiError(401, 'INVALID_REFRESH_TOKEN', 'Please sign in again');
  }
  const tokenHash = hashToken(rawToken);
  const now = new Date();

  // Atomically claim the token so two concurrent refreshes cannot both rotate it.
  const current = await RefreshToken.findOneAndUpdate(
    { tokenHash, revokedAt: null, expiresAt: { $gt: now } },
    { $set: { revokedAt: now, revokedReason: 'rotated' } },
    { new: false },
  );

  if (!current) {
    const existing = await RefreshToken.findOne({ tokenHash });
    if (!existing || existing.expiresAt <= now) {
      throw new ApiError(401, 'INVALID_REFRESH_TOKEN', 'Your session has expired. Please sign in again.');
    }
    const withinGrace =
      existing.revokedReason === 'rotated' &&
      now.getTime() - existing.revokedAt.getTime() <= env.refreshReuseGraceSeconds * 1000;

    if (withinGrace) {
      const user = await loadActiveUser(existing.user);
      return { user, token: null };
    }

    if (existing.revokedReason === 'rotated') {
      // A token that was already exchanged is being used again: treat as theft.
      await RefreshToken.updateMany(
        { family: existing.family, revokedAt: null },
        { $set: { revokedAt: now, revokedReason: 'reuse_detected' } },
      );
      throw new ApiError(401, 'REFRESH_TOKEN_REUSED', 'Your session was ended for security reasons. Please sign in again.');
    }
    throw new ApiError(401, 'INVALID_REFRESH_TOKEN', 'Your session has ended. Please sign in again.');
  }

  let user;
  try {
    user = await loadActiveUser(current.user);
  } catch (err) {
    await RefreshToken.updateOne({ _id: current._id }, { $set: { revokedReason: 'user_disabled' } });
    throw err;
  }

  const { token, doc } = await issueRefreshToken(user, { family: current.family, ip, userAgent });
  await RefreshToken.updateOne({ _id: current._id }, { $set: { replacedByHash: doc.tokenHash } });
  return { user, token };
}

async function loadActiveUser(userId) {
  const user = await User.findById(userId);
  if (!user) throw new ApiError(401, 'INVALID_REFRESH_TOKEN', 'Please sign in again');
  if (!user.isActive) throw new ApiError(401, 'ACCOUNT_DISABLED', 'This account has been disabled');
  return user;
}

export async function revokeRefreshToken(rawToken, reason = 'logout') {
  if (!rawToken) return;
  await RefreshToken.updateOne(
    { tokenHash: hashToken(rawToken), revokedAt: null },
    { $set: { revokedAt: new Date(), revokedReason: reason } },
  );
}

export async function revokeAllUserTokens(userId, reason) {
  await RefreshToken.updateMany(
    { user: userId, revokedAt: null },
    { $set: { revokedAt: new Date(), revokedReason: reason } },
  );
}

// ---------------------------------------------------------------- cookie helpers

export function refreshCookieOptions() {
  return {
    httpOnly: true, // JavaScript can never read it (XSS cannot steal it)
    secure: env.cookieSecure, // HTTPS only in production
    sameSite: env.cookieSameSite, // "none" for cross-site frontend/API, else "lax"
    domain: env.cookieDomain,
    path: REFRESH_COOKIE_PATH, // only sent to /api/auth/*, not to every API call
    maxAge: env.refreshTokenTtlDays * 24 * 60 * 60 * 1000,
  };
}

export function setRefreshCookie(res, token) {
  res.cookie(REFRESH_COOKIE_NAME, token, refreshCookieOptions());
}

export function clearRefreshCookie(res) {
  const { maxAge, ...opts } = refreshCookieOptions();
  res.clearCookie(REFRESH_COOKIE_NAME, opts);
}
```

### `backend/src/services/auditService.js`

**Purpose:** NEW. Writes audit entries without ever failing the request.

```javascript
import { AuditLog } from '../models/AuditLog.js';

/**
 * Record an audit entry. Never throws: a failed audit write must not break the request,
 * but it is logged so operators notice.
 */
export async function recordAudit(req, { action, entityType, entityId = null, outcome = 'success', message = '', metadata = {}, actor } = {}) {
  try {
    await AuditLog.create({
      actor: actor !== undefined ? actor : req?.user?.id || null,
      actorRole: req?.user?.role || 'anonymous',
      action,
      entityType,
      entityId,
      outcome,
      message: String(message).slice(0, 500),
      metadata,
      ip: req?.ip || null,
      userAgent: req?.get?.('user-agent')?.slice(0, 300) || null,
    });
  } catch (err) {
    console.error('[audit] Failed to record audit entry:', action, err.message);
  }
}
```

### `backend/src/middleware/authMiddleware.js`

**Purpose:** NEW. authenticate: verifies the token and reloads the user from MongoDB (active, role, tokenVersion); enforces a pending password change.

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
    .select('name email role isActive tokenVersion mustChangePassword department campus')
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
  };

  const path = req.originalUrl.split('?')[0].replace(/\/$/, '');
  if (user.mustChangePassword && !PASSWORD_CHANGE_ALLOWED.has(path)) {
    throw new ApiError(403, 'PASSWORD_CHANGE_REQUIRED', 'You must change your password before continuing');
  }

  return next();
}
```

### `backend/src/middleware/roleMiddleware.js`

**Purpose:** NEW. authorize(...roles) and requirePermission(...perms); audits denied attempts.

```javascript
import { hasAllPermissions } from '../config/permissions.js';
import { recordAudit } from '../services/auditService.js';
import { ApiError } from '../utils/ApiError.js';

function deny(req, required) {
  // Denied attempts are audited so admins can see e.g. staff probing admin endpoints.
  recordAudit(req, {
    action: 'access.denied',
    entityType: 'Route',
    outcome: 'denied',
    message: `${req.method} ${req.originalUrl.split('?')[0]}`,
    metadata: { required },
  });
  return ApiError.forbidden();
}

/** Allow only the listed roles. Prefer requirePermission() for new routes. */
export function authorize(...roles) {
  return (req, _res, next) => {
    if (!req.user) return next(ApiError.unauthorized());
    if (!roles.includes(req.user.role)) return next(deny(req, roles));
    return next();
  };
}

/** Require ALL listed permissions (see config/permissions.js). */
export function requirePermission(...permissions) {
  return (req, _res, next) => {
    if (!req.user) return next(ApiError.unauthorized());
    if (!hasAllPermissions(req.user.role, permissions)) return next(deny(req, permissions));
    return next();
  };
}
```

### `backend/src/middleware/rateLimiters.js`

**Purpose:** NEW. Login brute-force limiter (failed attempts only) and sensitive-action limiter.

```javascript
import rateLimit from 'express-rate-limit';
import { env } from '../config/env.js';

const message = (msg) => ({ success: false, error: { code: 'RATE_LIMITED', message: msg } });

/** Brute-force protection for login: counts only FAILED attempts per IP. */
export const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: env.loginRateLimit,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  skipSuccessfulRequests: true,
  skip: () => env.isTest,
  message: message('Too many failed sign-in attempts. Please wait 15 minutes and try again.'),
});

/** Password change / sensitive auth actions. */
export const sensitiveAuthLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  skip: () => env.isTest,
  message: message('Too many requests. Please wait and try again.'),
});
```

### `backend/src/middleware/validate.js`

**Purpose:** NEW. Strict zod body validation with field-level error details.

```javascript
import { ApiError } from '../utils/ApiError.js';

/**
 * Validate and replace req.body with the parsed result of a zod schema.
 * Schemas are `.strict()`, so unexpected fields (e.g. "role" on a profile update) are rejected.
 */
export function validateBody(schema) {
  return (req, _res, next) => {
    const result = schema.safeParse(req.body ?? {});
    if (!result.success) {
      const details = result.error.issues.map((i) => ({
        field: i.path.join('.') || '(body)',
        message: i.message,
      }));
      return next(new ApiError(400, 'VALIDATION_ERROR', 'Please correct the highlighted fields', details));
    }
    req.body = result.data;
    return next();
  };
}
```

### `backend/src/validation/authSchemas.js`

**Purpose:** NEW. Schemas for login, profile, password change, user create/update and password reset.

```javascript
import { z } from 'zod';
import { ROLE_VALUES } from '../config/constants.js';

export const emailSchema = z
  .string({ required_error: 'Email is required', invalid_type_error: 'Email must be text' })
  .trim()
  .toLowerCase()
  .min(1, 'Email is required')
  .max(254, 'Email is too long')
  .email('Enter a valid email address');

// Complexity rules are applied in controllers with utils/passwordPolicy.js (they need the
// user's email/name). Here we only bound the size.
const passwordInput = z
  .string({ required_error: 'Password is required', invalid_type_error: 'Password must be text' })
  .min(1, 'Password is required')
  .max(200, 'Password is too long');

const objectId = z.string().regex(/^[a-f0-9]{24}$/i, 'Invalid id');
const name = z.string().trim().min(2, 'Name must be at least 2 characters').max(100, 'Name is too long');
const phone = z
  .string()
  .trim()
  .max(20, 'Phone number is too long')
  .regex(/^[+\d][\d\s-]*$|^$/, 'Phone may contain digits, spaces, "-" and a leading "+"');

export const loginSchema = z.object({ email: emailSchema, password: passwordInput }).strict();

export const updateProfileSchema = z
  .object({ name: name.optional(), phone: phone.optional() })
  .strict()
  .refine((v) => Object.keys(v).length > 0, { message: 'Nothing to update' });

export const changePasswordSchema = z
  .object({ currentPassword: passwordInput, newPassword: passwordInput })
  .strict();

export const createUserSchema = z
  .object({
    name,
    email: emailSchema,
    role: z.enum(ROLE_VALUES, { errorMap: () => ({ message: 'Choose a valid role' }) }),
    password: passwordInput,
    phone: phone.optional(),
    department: objectId.nullable().optional(),
    campus: objectId.nullable().optional(),
    mustChangePassword: z.boolean().optional().default(true),
  })
  .strict();

export const updateUserSchema = z
  .object({
    name: name.optional(),
    email: emailSchema.optional(),
    role: z.enum(ROLE_VALUES, { errorMap: () => ({ message: 'Choose a valid role' }) }).optional(),
    phone: phone.optional(),
    department: objectId.nullable().optional(),
    campus: objectId.nullable().optional(),
    isActive: z.boolean().optional(),
  })
  .strict()
  .refine((v) => Object.keys(v).length > 0, { message: 'Nothing to update' });

export const resetPasswordSchema = z.object({ newPassword: passwordInput }).strict();
```

### `backend/src/utils/passwordPolicy.js`

**Purpose:** NEW. Password rules (length, letters+digits, common passwords, name/email, 72-byte limit).

```javascript
/**
 * Password policy shared by user creation, password change and admin reset.
 * Dependency-free so it can be unit tested in isolation.
 */
export const PASSWORD_MIN_LENGTH = 10;
// bcrypt only uses the first 72 BYTES of a password; reject longer ones instead of silently truncating.
export const PASSWORD_MAX_BYTES = 72;

const COMMON = new Set([
  'password123',
  'password1234',
  'passw0rd123',
  'qwerty12345',
  'qwertyuiop1',
  '1234567890a',
  'abc1234567',
  'welcome123',
  'welcome1234',
  'admin12345',
  'admin123456',
  'iloveyou123',
  'letmein1234',
  'college123',
  'college1234',
  'principal123',
]);

/** Returns a list of human-readable problems; an empty list means the password is acceptable. */
export function checkPassword(password, { email = '', name = '' } = {}) {
  const problems = [];
  if (typeof password !== 'string' || password.length === 0) return ['Password is required'];

  if (password.length < PASSWORD_MIN_LENGTH) problems.push(`Use at least ${PASSWORD_MIN_LENGTH} characters`);
  if (Buffer.byteLength(password, 'utf8') > PASSWORD_MAX_BYTES) problems.push(`Use at most ${PASSWORD_MAX_BYTES} bytes`);
  if (!/[A-Za-z]/.test(password)) problems.push('Include at least one letter');
  if (!/\d/.test(password)) problems.push('Include at least one number');
  if (/^\s|\s$/.test(password)) problems.push('Do not start or end with a space');

  const lower = password.toLowerCase();
  if (COMMON.has(lower)) problems.push('This password is too common');

  const local = String(email).split('@')[0].toLowerCase();
  if (local.length >= 4 && lower.includes(local)) problems.push('Do not include your email name in the password');

  const firstName = String(name).trim().split(/\s+/)[0]?.toLowerCase() || '';
  if (firstName.length >= 4 && lower.includes(firstName)) problems.push('Do not include your name in the password');

  return problems;
}
```

### `backend/src/utils/serializeUser.js`

**Purpose:** NEW. Allow-list of user fields that may leave the server, plus permissions.

```javascript
import { ROLE_LABELS } from '../config/constants.js';
import { permissionsFor } from '../config/permissions.js';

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
    lastLoginAt: u.lastLoginAt ?? null,
    createdAt: u.createdAt,
    updatedAt: u.updatedAt,
  };
  if (includePermissions) out.permissions = permissionsFor(u.role);
  return out;
}
```

---

## Backend — controllers, routes, app

### `backend/src/controllers/authController.js`

**Purpose:** NEW. Login (with lockout and timing equaliser), refresh, logout, logout-all, profile, password change.

```javascript
import bcrypt from 'bcryptjs';
import { env } from '../config/env.js';
import { BCRYPT_ROUNDS, User } from '../models/User.js';
import { recordAudit } from '../services/auditService.js';
import {
  REFRESH_COOKIE_NAME,
  accessTokenExpiresIn,
  clearRefreshCookie,
  issueRefreshToken,
  revokeAllUserTokens,
  revokeRefreshToken,
  rotateRefreshToken,
  setRefreshCookie,
  signAccessToken,
} from '../services/tokenService.js';
import { ApiError } from '../utils/ApiError.js';
import { ok } from '../utils/apiResponse.js';
import { checkPassword } from '../utils/passwordPolicy.js';
import { serializeUser } from '../utils/serializeUser.js';

// Compared against when the email does not exist, so response time does not reveal
// whether an account exists.
const DUMMY_HASH = bcrypt.hashSync('timing-equaliser-not-a-real-password', BCRYPT_ROUNDS);
const INVALID_CREDENTIALS = () => new ApiError(401, 'INVALID_CREDENTIALS', 'Invalid email or password');

const PROFILE_POPULATE = [
  { path: 'department', select: 'name code' },
  { path: 'campus', select: 'name code' },
];

/** Requests that rely on the refresh cookie must carry this header (CSRF defence). */
function assertCsrfHeader(req) {
  if (req.get('x-requested-with') !== 'XMLHttpRequest') {
    throw new ApiError(403, 'CSRF_CHECK_FAILED', 'Missing X-Requested-With header');
  }
}

async function buildSession(req, res, user, { refreshToken } = {}) {
  if (refreshToken) setRefreshCookie(res, refreshToken);
  const accessToken = signAccessToken(user);
  const populated = await User.findById(user._id).populate(PROFILE_POPULATE);
  return {
    accessToken,
    tokenType: 'Bearer',
    expiresIn: accessTokenExpiresIn(accessToken),
    user: serializeUser(populated, { includePermissions: true }),
  };
}

// POST /api/auth/login
export async function login(req, res) {
  const { email, password } = req.body;
  const user = await User.findOne({ email }).select('+passwordHash +failedLoginAttempts +lockUntil');

  if (!user) {
    await bcrypt.compare(password, DUMMY_HASH);
    await recordAudit(req, { action: 'auth.login', entityType: 'User', outcome: 'failure', message: 'Unknown email', metadata: { email } });
    throw INVALID_CREDENTIALS();
  }

  if (user.lockUntil && user.lockUntil > new Date()) {
    const minutes = Math.ceil((user.lockUntil.getTime() - Date.now()) / 60000);
    throw new ApiError(423, 'ACCOUNT_LOCKED', `Too many failed attempts. Try again in ${minutes} minute(s).`);
  }

  const valid = await user.comparePassword(password);
  if (!valid) {
    const attempts = (user.failedLoginAttempts || 0) + 1;
    const lock = attempts >= env.maxFailedLogins;
    await User.updateOne(
      { _id: user._id },
      lock
        ? { $set: { failedLoginAttempts: 0, lockUntil: new Date(Date.now() + env.lockoutMinutes * 60000) } }
        : { $set: { failedLoginAttempts: attempts } },
    );
    await recordAudit(req, {
      action: 'auth.login',
      entityType: 'User',
      entityId: user._id,
      actor: user._id,
      outcome: 'failure',
      message: lock ? 'Wrong password — account locked' : 'Wrong password',
    });
    if (lock) {
      throw new ApiError(423, 'ACCOUNT_LOCKED', `Too many failed attempts. Try again in ${env.lockoutMinutes} minutes.`);
    }
    throw INVALID_CREDENTIALS();
  }

  // Only revealed after a correct password, so it does not leak account status to guessers.
  if (!user.isActive) {
    await recordAudit(req, { action: 'auth.login', entityType: 'User', entityId: user._id, actor: user._id, outcome: 'denied', message: 'Disabled account' });
    throw new ApiError(403, 'ACCOUNT_DISABLED', 'This account has been disabled. Please contact the administrator.');
  }

  await User.updateOne({ _id: user._id }, { $set: { failedLoginAttempts: 0, lockUntil: null, lastLoginAt: new Date() } });
  const { token } = await issueRefreshToken(user, { ip: req.ip, userAgent: req.get('user-agent') });
  await recordAudit(req, { action: 'auth.login', entityType: 'User', entityId: user._id, actor: user._id, message: 'Signed in' });

  return ok(res, await buildSession(req, res, user, { refreshToken: token }));
}

// POST /api/auth/refresh
export async function refresh(req, res) {
  assertCsrfHeader(req);
  const raw = req.cookies?.[REFRESH_COOKIE_NAME];
  if (!raw) throw new ApiError(401, 'NO_REFRESH_TOKEN', 'Not signed in');
  try {
    const { user, token } = await rotateRefreshToken(raw, { ip: req.ip, userAgent: req.get('user-agent') });
    return ok(res, await buildSession(req, res, user, { refreshToken: token }));
  } catch (err) {
    clearRefreshCookie(res);
    throw err;
  }
}

// POST /api/auth/logout  (works even with an expired access token)
export async function logout(req, res) {
  assertCsrfHeader(req);
  const raw = req.cookies?.[REFRESH_COOKIE_NAME];
  await revokeRefreshToken(raw, 'logout');
  clearRefreshCookie(res);
  await recordAudit(req, { action: 'auth.logout', entityType: 'User', message: 'Signed out' });
  return ok(res, { loggedOut: true });
}

// POST /api/auth/logout-all
export async function logoutAll(req, res) {
  await User.updateOne({ _id: req.user.id }, { $inc: { tokenVersion: 1 } });
  await revokeAllUserTokens(req.user.id, 'logout_all');
  clearRefreshCookie(res);
  await recordAudit(req, { action: 'auth.logout_all', entityType: 'User', entityId: req.user.id, message: 'Signed out of all devices' });
  return ok(res, { loggedOut: true });
}

// GET /api/auth/profile
export async function getProfile(req, res) {
  const user = await User.findById(req.user.id).populate(PROFILE_POPULATE);
  if (!user) throw ApiError.notFound('User not found');
  return ok(res, serializeUser(user, { includePermissions: true }));
}

// PUT /api/auth/profile  (name and phone only — role/email/isActive are admin-only)
export async function updateProfile(req, res) {
  const user = await User.findById(req.user.id);
  if (!user) throw ApiError.notFound('User not found');
  if (req.body.name !== undefined) user.name = req.body.name;
  if (req.body.phone !== undefined) user.phone = req.body.phone;
  await user.save();
  await user.populate(PROFILE_POPULATE);
  await recordAudit(req, { action: 'user.profile_update', entityType: 'User', entityId: user._id, metadata: { fields: Object.keys(req.body) } });
  return ok(res, serializeUser(user, { includePermissions: true }));
}

// PUT /api/auth/password
export async function changePassword(req, res) {
  const { currentPassword, newPassword } = req.body;
  const user = await User.findById(req.user.id).select('+passwordHash');
  if (!user) throw ApiError.notFound('User not found');

  // 400 (not 401) so the frontend does not mistake this for an expired session.
  if (!(await user.comparePassword(currentPassword))) {
    await recordAudit(req, { action: 'auth.password_change', entityType: 'User', entityId: user._id, outcome: 'failure', message: 'Wrong current password' });
    throw new ApiError(400, 'INVALID_CURRENT_PASSWORD', 'Current password is incorrect', [
      { field: 'currentPassword', message: 'Current password is incorrect' },
    ]);
  }
  if (currentPassword === newPassword) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'Choose a password different from the current one', [
      { field: 'newPassword', message: 'New password must be different' },
    ]);
  }
  const problems = checkPassword(newPassword, { email: user.email, name: user.name });
  if (problems.length) {
    throw new ApiError(400, 'WEAK_PASSWORD', 'Password does not meet the requirements', problems.map((m) => ({ field: 'newPassword', message: m })));
  }

  user.passwordHash = await User.hashPassword(newPassword);
  user.passwordChangedAt = new Date();
  user.mustChangePassword = false;
  user.tokenVersion = (user.tokenVersion || 0) + 1; // invalidates every existing access token
  await user.save();
  await revokeAllUserTokens(user._id, 'password_changed');
  await recordAudit(req, { action: 'auth.password_change', entityType: 'User', entityId: user._id, message: 'Password changed; other sessions signed out' });

  // Keep THIS device signed in with a fresh session.
  const { token } = await issueRefreshToken(user, { ip: req.ip, userAgent: req.get('user-agent') });
  return ok(res, await buildSession(req, res, user, { refreshToken: token }));
}
```

### `backend/src/controllers/userController.js`

**Purpose:** NEW. User list/get/create/update/reset-password/delete with self-protection and last-Super-Admin rules.

```javascript
import { ROLES, ROLE_VALUES } from '../config/constants.js';
import { Campus, Department, User } from '../models/index.js';
import { recordAudit } from '../services/auditService.js';
import { revokeAllUserTokens } from '../services/tokenService.js';
import { ApiError } from '../utils/ApiError.js';
import { created, ok, paginationMeta, parsePagination } from '../utils/apiResponse.js';
import { checkPassword } from '../utils/passwordPolicy.js';
import { serializeUser } from '../utils/serializeUser.js';
import { assertObjectId, pickEnum } from '../utils/validators.js';

const POPULATE = [
  { path: 'department', select: 'name code' },
  { path: 'campus', select: 'name code' },
];

function weakPassword(problems, field = 'password') {
  return new ApiError(400, 'WEAK_PASSWORD', 'Password does not meet the requirements', problems.map((m) => ({ field, message: m })));
}

async function assertRefsExist({ department, campus }) {
  if (department) {
    if (!(await Department.exists({ _id: department }))) throw ApiError.badRequest('Department not found', [{ field: 'department', message: 'Department not found' }]);
  }
  if (campus) {
    if (!(await Campus.exists({ _id: campus }))) throw ApiError.badRequest('Campus not found', [{ field: 'campus', message: 'Campus not found' }]);
  }
}

/** Throws if the change would leave the system without an active Super Admin. */
async function assertNotLastSuperAdmin(target) {
  if (target.role !== ROLES.SUPER_ADMIN || !target.isActive) return;
  const others = await User.countDocuments({ _id: { $ne: target._id }, role: ROLES.SUPER_ADMIN, isActive: true });
  if (others === 0) {
    throw new ApiError(409, 'LAST_SUPER_ADMIN', 'At least one active Super Admin must remain');
  }
}

async function loadTarget(id) {
  assertObjectId(id);
  const user = await User.findById(id);
  if (!user) throw ApiError.notFound('User not found');
  return user;
}

// GET /api/users
export async function listUsers(req, res) {
  const pg = parsePagination(req.query);
  const filter = {};
  const role = pickEnum(req.query.role, ROLE_VALUES);
  if (role) filter.role = role;
  if (req.query.isActive === 'true') filter.isActive = true;
  if (req.query.isActive === 'false') filter.isActive = false;
  if (typeof req.query.search === 'string' && req.query.search.trim()) {
    const safe = req.query.search.trim().slice(0, 60).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    filter.$or = [{ name: new RegExp(safe, 'i') }, { email: new RegExp(safe, 'i') }];
  }

  const [items, total] = await Promise.all([
    User.find(filter).populate(POPULATE).sort({ createdAt: -1 }).skip(pg.skip).limit(pg.limit),
    User.countDocuments(filter),
  ]);
  return ok(res, items.map((u) => serializeUser(u)), paginationMeta(pg, total));
}

// GET /api/users/:id
export async function getUser(req, res) {
  const user = await loadTarget(req.params.id);
  await user.populate(POPULATE);
  return ok(res, serializeUser(user, { includePermissions: true }));
}

// POST /api/users  and  POST /api/auth/register
export async function createUser(req, res) {
  const { name, email, role, password, phone, department, campus, mustChangePassword } = req.body;

  const problems = checkPassword(password, { email, name });
  if (problems.length) throw weakPassword(problems);
  if (await User.exists({ email })) {
    throw ApiError.conflict('A user with this email already exists', [{ field: 'email', message: 'Email already in use' }]);
  }
  await assertRefsExist({ department, campus });

  const user = await User.create({
    name,
    email,
    role,
    phone: phone || '',
    department: department || null,
    campus: campus || null,
    passwordHash: await User.hashPassword(password),
    mustChangePassword,
    createdBy: req.user.id,
  });
  await user.populate(POPULATE);
  await recordAudit(req, { action: 'user.create', entityType: 'User', entityId: user._id, message: `Created ${email} as ${role}`, metadata: { role } });
  return created(res, serializeUser(user));
}

// PUT /api/users/:id
export async function updateUser(req, res) {
  const target = await loadTarget(req.params.id);
  const isSelf = String(target._id) === String(req.user.id);
  const changes = req.body;

  if (isSelf && changes.role !== undefined && changes.role !== target.role) {
    throw new ApiError(403, 'CANNOT_CHANGE_OWN_ROLE', 'You cannot change your own role');
  }
  if (isSelf && changes.isActive === false) {
    throw new ApiError(403, 'CANNOT_DISABLE_SELF', 'You cannot disable your own account');
  }

  const roleChanged = changes.role !== undefined && changes.role !== target.role;
  const disabling = changes.isActive === false && target.isActive;
  const emailChanged = changes.email !== undefined && changes.email !== target.email;

  if ((roleChanged && target.role === ROLES.SUPER_ADMIN) || disabling) await assertNotLastSuperAdmin(target);
  if (emailChanged && (await User.exists({ email: changes.email, _id: { $ne: target._id } }))) {
    throw ApiError.conflict('A user with this email already exists', [{ field: 'email', message: 'Email already in use' }]);
  }
  await assertRefsExist(changes);

  const before = { role: target.role, isActive: target.isActive, email: target.email };
  for (const key of ['name', 'email', 'role', 'phone', 'department', 'campus', 'isActive']) {
    if (changes[key] !== undefined) target[key] = changes[key];
  }

  // Security-relevant changes end the user's existing sessions immediately.
  const revoke = roleChanged || disabling || emailChanged;
  if (revoke) target.tokenVersion = (target.tokenVersion || 0) + 1;
  await target.save();
  if (revoke) await revokeAllUserTokens(target._id, disabling ? 'user_disabled' : 'admin_action');

  await target.populate(POPULATE);
  await recordAudit(req, {
    action: roleChanged ? 'user.role_change' : 'user.update',
    entityType: 'User',
    entityId: target._id,
    message: roleChanged ? `Role ${before.role} → ${target.role}` : `Updated ${target.email}`,
    metadata: { before, after: { role: target.role, isActive: target.isActive, email: target.email }, fields: Object.keys(changes) },
  });
  return ok(res, serializeUser(target));
}

// POST /api/users/:id/reset-password
export async function resetUserPassword(req, res) {
  const target = await loadTarget(req.params.id);
  if (String(target._id) === String(req.user.id)) {
    throw ApiError.badRequest('Use "Change password" on your profile to change your own password');
  }
  const problems = checkPassword(req.body.newPassword, { email: target.email, name: target.name });
  if (problems.length) throw weakPassword(problems, 'newPassword');

  target.passwordHash = await User.hashPassword(req.body.newPassword);
  target.passwordChangedAt = new Date();
  target.mustChangePassword = true;
  target.failedLoginAttempts = 0;
  target.lockUntil = null;
  target.tokenVersion = (target.tokenVersion || 0) + 1;
  await target.save();
  await revokeAllUserTokens(target._id, 'admin_action');
  await recordAudit(req, { action: 'user.password_reset', entityType: 'User', entityId: target._id, message: `Temporary password set for ${target.email}` });
  return ok(res, { reset: true, mustChangePassword: true });
}

// DELETE /api/users/:id  (soft delete + disable)
export async function deleteUser(req, res) {
  const target = await loadTarget(req.params.id);
  if (String(target._id) === String(req.user.id)) {
    throw new ApiError(403, 'CANNOT_DELETE_SELF', 'You cannot delete your own account');
  }
  await assertNotLastSuperAdmin(target);

  target.isActive = false;
  target.tokenVersion = (target.tokenVersion || 0) + 1;
  await target.softDelete(req.user.id);
  await revokeAllUserTokens(target._id, 'user_disabled');
  await recordAudit(req, { action: 'user.delete', entityType: 'User', entityId: target._id, message: `Deleted ${target.email}` });
  return ok(res, { deleted: true });
}
```

### `backend/src/routes/authRoutes.js`

**Purpose:** NEW. /api/auth routes.

```javascript
import { Router } from 'express';
import { PERMISSIONS } from '../config/permissions.js';
import {
  changePassword,
  getProfile,
  login,
  logout,
  logoutAll,
  refresh,
  updateProfile,
} from '../controllers/authController.js';
import { createUser } from '../controllers/userController.js';
import { authenticate } from '../middleware/authMiddleware.js';
import { loginLimiter, sensitiveAuthLimiter } from '../middleware/rateLimiters.js';
import { requireDb } from '../middleware/requireDb.js';
import { requirePermission } from '../middleware/roleMiddleware.js';
import { validateBody } from '../middleware/validate.js';
import {
  changePasswordSchema,
  createUserSchema,
  loginSchema,
  updateProfileSchema,
} from '../validation/authSchemas.js';

const router = Router();
router.use(requireDb);

// Public
router.post('/login', loginLimiter, validateBody(loginSchema), login);
router.post('/refresh', sensitiveAuthLimiter, refresh);
router.post('/logout', logout);

// Authenticated
router.post('/logout-all', authenticate, logoutAll);
router.get('/profile', authenticate, getProfile);
router.put('/profile', authenticate, validateBody(updateProfileSchema), updateProfile);
router.put('/password', sensitiveAuthLimiter, authenticate, validateBody(changePasswordSchema), changePassword);

// Registration is admin-only: there is no public sign-up.
router.post(
  '/register',
  authenticate,
  requirePermission(PERMISSIONS.USERS_MANAGE),
  validateBody(createUserSchema),
  createUser,
);

export default router;
```

### `backend/src/routes/userRoutes.js`

**Purpose:** NEW. /api/users routes (Super Admin).

```javascript
import { Router } from 'express';
import { PERMISSIONS } from '../config/permissions.js';
import {
  createUser,
  deleteUser,
  getUser,
  listUsers,
  resetUserPassword,
  updateUser,
} from '../controllers/userController.js';
import { authenticate } from '../middleware/authMiddleware.js';
import { requireDb } from '../middleware/requireDb.js';
import { requirePermission } from '../middleware/roleMiddleware.js';
import { validateBody } from '../middleware/validate.js';
import { createUserSchema, resetPasswordSchema, updateUserSchema } from '../validation/authSchemas.js';

const router = Router();
router.use(requireDb, authenticate);

const canRead = requirePermission(PERMISSIONS.USERS_READ);
const canManage = requirePermission(PERMISSIONS.USERS_MANAGE);

router.get('/', canRead, listUsers);
router.get('/:id', canRead, getUser);
router.post('/', canManage, validateBody(createUserSchema), createUser);
router.put('/:id', canManage, validateBody(updateUserSchema), updateUser);
router.post('/:id/reset-password', canManage, validateBody(resetPasswordSchema), resetUserPassword);
router.delete('/:id', canManage, deleteUser);

export default router;
```

### `backend/src/routes/index.js`

**Purpose:** UPDATED. Mounts the auth and user routes; protects the dashboard and screens with permissions.

```javascript
import { Router } from 'express';
import { PERMISSIONS } from '../config/permissions.js';
import { getDashboardSummary } from '../controllers/dashboard.controller.js';
import { getHealth } from '../controllers/health.controller.js';
import { getScreen, getScreenStatus, listScreens } from '../controllers/screens.controller.js';
import { getSimulatorContent } from '../controllers/simulator.controller.js';
import { authenticate } from '../middleware/authMiddleware.js';
import { requireDb } from '../middleware/requireDb.js';
import { requirePermission } from '../middleware/roleMiddleware.js';
import authRoutes from './authRoutes.js';
import userRoutes from './userRoutes.js';

/**
 * Route protection summary (Phase 2):
 *   /health                         public
 *   /auth/login, /refresh, /logout  public (refresh/logout need the httpOnly cookie + CSRF header)
 *   /simulator/screens/:id/content  public, simulated screens only, published content only
 *                                   (a TV running the simulator has no user session)
 *   everything else                 authenticate + permission check
 */
const router = Router();

router.get('/health', getHealth);

router.use('/auth', authRoutes);
router.use('/users', userRoutes);

router.get('/dashboard/summary', requireDb, authenticate, requirePermission(PERMISSIONS.DASHBOARD_READ), getDashboardSummary);

const screensRead = [requireDb, authenticate, requirePermission(PERMISSIONS.SCREENS_READ)];
router.get('/screens', ...screensRead, listScreens);
router.get('/screens/:id', ...screensRead, getScreen);
router.get('/screens/:id/status', ...screensRead, getScreenStatus);

router.get('/simulator/screens/:id/content', requireDb, getSimulatorContent);

export default router;
```

### `backend/src/app.js`

**Purpose:** UPDATED. cookie-parser and CORS allowed headers for credentials and X-Requested-With.

```javascript
import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import morgan from 'morgan';
import { env } from './config/env.js';
import { errorHandler, notFound } from './middleware/errorHandler.js';
import apiRoutes from './routes/index.js';
import { ApiError } from './utils/ApiError.js';

export function createApp() {
  const app = express();

  // Needed behind Render/Nginx so rate limiting sees the real client IP.
  app.set('trust proxy', 1);
  app.disable('x-powered-by');

  app.use(helmet());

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

  if (!env.isTest) app.use(morgan(env.isProduction ? 'combined' : 'dev'));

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

---

## Backend — scripts

### `backend/scripts/migrate-phase2.js`

**Purpose:** NEW. Database migration: faculty → staff, new field defaults, indexes.

```javascript
/**
 * Phase 2 database migration (idempotent — safe to run more than once).
 *   1. Renames role "faculty" → "staff" on existing users.
 *   2. Adds mustChangePassword / tokenVersion / failedLoginAttempts defaults to old user documents.
 *   3. Builds indexes for users and the new refreshtokens collection (incl. TTL index).
 * Usage:  npm run migrate:phase2
 */
import mongoose from 'mongoose';
import { env } from '../src/config/env.js';
import { RefreshToken, User } from '../src/models/index.js';

async function main() {
  console.log(`[migrate] Connecting to ${env.mongodbUri.replace(/\/\/[^@]*@/, '//***@')}`);
  await mongoose.connect(env.mongodbUri, { serverSelectionTimeoutMS: 8000 });
  const users = mongoose.connection.collection('users'); // raw collection: bypasses the new role enum

  const renamed = await users.updateMany({ role: 'faculty' }, { $set: { role: 'staff' } });
  console.log(`[migrate] Roles faculty → staff: ${renamed.modifiedCount}`);

  const defaults = [
    ['mustChangePassword', false],
    ['tokenVersion', 0],
    ['failedLoginAttempts', 0],
    ['lockUntil', null],
  ];
  for (const [field, value] of defaults) {
    const r = await users.updateMany({ [field]: { $exists: false } }, { $set: { [field]: value } });
    console.log(`[migrate] Default ${field}: ${r.modifiedCount}`);
  }

  await User.syncIndexes();
  await RefreshToken.syncIndexes();
  console.log('[migrate] Indexes synced for users and refreshtokens');
  console.log('[migrate] Done.');
}

main()
  .catch((err) => {
    console.error('[migrate] Failed:', err.message);
    process.exitCode = 1;
  })
  .finally(() => mongoose.disconnect());
```

### `backend/scripts/seedDemoUsers.js`

**Purpose:** NEW. One demo account per role plus a disabled account (development only).

```javascript
/**
 * Creates one DEMO account per role so you can test role-based access locally:
 *   principal@college.local, staff@college.local, operator@college.local,
 *   viewer@college.local, disabled@college.local (isActive=false)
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

### `backend/scripts/seed.js`

**Purpose:** UPDATED. Applies the password policy to the seeded Super Admin.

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

  const demoScreen = (code, name, building, location, departments, dims) => ({
    filter: { code },
    values: {
      name,
      campus: campus._id,
      building,
      location,
      departments,
      dimensions: dims,
      controller: { brand: 'simulated', model: 'Browser simulator', protocol: 'simulated', notes: 'DEMO RECORD — not a physical device' },
      gateway: gateway._id,
      integrationMode: 'simulated',
      isDemo: true,
      capabilities: { text: true, scrolling: true, image: true, video: true, displayConfirmation: false },
    },
  });

  const screens = [
    demoScreen('MAIN-GATE', 'Main Gate LED', 'Main Gate', 'Entrance arch, facing road', [admin._id], { widthPx: 384, heightPx: 96 }),
    demoScreen('CSE-DEPT', 'CSE Department LED', 'CSE Block', 'Ground floor lobby', [cse._id], { widthPx: 256, heightPx: 128 }),
    demoScreen('AUDITORIUM', 'Auditorium LED', 'Auditorium', 'Stage right wall', [admin._id, cse._id, ece._id], { widthPx: 1920, heightPx: 1080 }),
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

---

## Backend — tests

### `backend/tests/helpers/testUtils.js`

**Purpose:** NEW. In-memory MongoDB, user factory, bearer-token and cookie helpers.

```javascript
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { User } from '../../src/models/index.js';
import { signAccessToken } from '../../src/services/tokenService.js';

export const TEST_PASSWORD = 'Campus-Test-2026';

let mongo;

export async function startDb() {
  mongo = await MongoMemoryServer.create();
  await mongoose.connect(mongo.getUri());
  await Promise.all(Object.values(mongoose.models).map((m) => m.syncIndexes()));
}

export async function stopDb() {
  await mongoose.disconnect();
  await mongo?.stop();
}

let counter = 0;
/** Create a user with a real bcrypt hash of TEST_PASSWORD (or `password`). */
export async function createUser({ role = 'staff', password = TEST_PASSWORD, ...rest } = {}) {
  counter += 1;
  return User.create({
    name: rest.name || `Test ${role} ${counter}`,
    email: rest.email || `${role}.${counter}@test.local`,
    passwordHash: await User.hashPassword(password),
    role,
    ...rest,
  });
}

/** Authorization header with a freshly signed access token for the user. */
export function bearer(user) {
  return { Authorization: `Bearer ${signAccessToken(user)}` };
}

/** Extract "name=value" of the refresh cookie from a supertest response. */
export function refreshCookieFrom(res) {
  const cookies = res.headers['set-cookie'] || [];
  const c = cookies.find((x) => x.startsWith('scl_refresh='));
  return c ? c.split(';')[0] : null;
}

export const CSRF = { 'X-Requested-With': 'XMLHttpRequest' };
```

### `backend/tests/auth.test.js`

**Purpose:** NEW. Login, token, refresh, logout, profile and password tests.

```javascript
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { env } from '../src/config/env.js';
import { AuditLog, RefreshToken, User } from '../src/models/index.js';
import { hashToken } from '../src/services/tokenService.js';
import { CSRF, TEST_PASSWORD, bearer, createUser, refreshCookieFrom, startDb, stopDb } from './helpers/testUtils.js';

let app;
before(async () => {
  await startDb();
  app = createApp();
});
after(stopDb);

const login = (email, password = TEST_PASSWORD) => request(app).post('/api/auth/login').send({ email, password });

describe('POST /api/auth/login', () => {
  it('logs in with correct credentials and returns token, user and httpOnly cookie', async () => {
    const user = await createUser({ role: 'staff', email: 'correct@test.local' });
    const res = await login('CORRECT@test.local ').expect(200); // case/space-insensitive email

    assert.equal(res.body.success, true);
    assert.equal(res.body.data.tokenType, 'Bearer');
    assert.ok(res.body.data.accessToken.split('.').length === 3);
    assert.equal(res.body.data.expiresIn, 15 * 60);
    assert.equal(res.body.data.user.email, 'correct@test.local');
    assert.ok(res.body.data.user.permissions.includes('announcements:create'));

    const cookie = res.headers['set-cookie'].find((c) => c.startsWith('scl_refresh='));
    assert.match(cookie, /HttpOnly/i);
    assert.match(cookie, /Path=\/api\/auth/);
    assert.match(cookie, /SameSite=Lax/i);

    const fresh = await User.findById(user._id);
    assert.ok(fresh.lastLoginAt);
  });

  it('never returns password hashes or security fields', async () => {
    await createUser({ email: 'nohash@test.local' });
    const res = await login('nohash@test.local').expect(200);
    const body = JSON.stringify(res.body);
    for (const secret of ['passwordHash', '$2a$', '$2b$', 'tokenVersion', 'failedLoginAttempts', 'lockUntil']) {
      assert.ok(!body.includes(secret), `response leaked ${secret}`);
    }
  });

  it('rejects an incorrect password with a generic message', async () => {
    await createUser({ email: 'wrongpw@test.local' });
    const res = await login('wrongpw@test.local', 'Not-The-Password-1').expect(401);
    assert.equal(res.body.error.code, 'INVALID_CREDENTIALS');
    assert.equal(res.body.error.message, 'Invalid email or password');
  });

  it('gives the same answer for an unknown email', async () => {
    const res = await login('nobody@test.local').expect(401);
    assert.equal(res.body.error.code, 'INVALID_CREDENTIALS');
  });

  it('rejects an invalid email format with field details', async () => {
    const res = await login('not-an-email').expect(400);
    assert.equal(res.body.error.code, 'VALIDATION_ERROR');
    assert.equal(res.body.error.details[0].field, 'email');
  });

  it('rejects missing password and unexpected fields', async () => {
    await request(app).post('/api/auth/login').send({ email: 'a@test.local' }).expect(400);
    await request(app).post('/api/auth/login').send({ email: 'a@test.local', password: 'x', role: 'super_admin' }).expect(400);
  });

  it('refuses login for a disabled user even with the correct password', async () => {
    await createUser({ email: 'disabled@test.local', isActive: false });
    const res = await login('disabled@test.local').expect(403);
    assert.equal(res.body.error.code, 'ACCOUNT_DISABLED');
    assert.equal(res.headers['set-cookie'], undefined);
  });

  it(`locks the account after ${env.maxFailedLogins} wrong passwords`, async () => {
    await createUser({ email: 'lockme@test.local' });
    for (let i = 1; i < env.maxFailedLogins; i += 1) await login('lockme@test.local', 'Wrong-Password-1').expect(401);
    const locked = await login('lockme@test.local', 'Wrong-Password-1').expect(423);
    assert.equal(locked.body.error.code, 'ACCOUNT_LOCKED');
    // Even the right password is refused while locked
    await login('lockme@test.local').expect(423);
  });

  it('records failed and successful logins in the audit log', async () => {
    const before = await AuditLog.countDocuments({ action: 'auth.login' });
    await login('nobody2@test.local').expect(401);
    assert.equal(await AuditLog.countDocuments({ action: 'auth.login' }), before + 1);
  });
});

describe('access token verification', () => {
  let user;
  before(async () => {
    user = await createUser({ role: 'staff', email: 'tokens@test.local' });
  });

  const sign = (payload, opts = {}) =>
    jwt.sign({ role: 'staff', tv: 0, typ: 'access', ...payload }, env.jwtSecret, {
      algorithm: 'HS256',
      issuer: env.jwtIssuer,
      audience: env.jwtAudience,
      subject: String(user._id),
      ...opts,
    });

  it('accepts a valid token', async () => {
    const res = await request(app).get('/api/auth/profile').set(bearer(user)).expect(200);
    assert.equal(res.body.data.email, 'tokens@test.local');
  });

  it('rejects requests with no token', async () => {
    const res = await request(app).get('/api/auth/profile').expect(401);
    assert.equal(res.body.error.code, 'UNAUTHORIZED');
  });

  it('rejects an expired token with TOKEN_EXPIRED', async () => {
    const expired = sign({ exp: Math.floor(Date.now() / 1000) - 60 });
    const res = await request(app).get('/api/auth/profile').set('Authorization', `Bearer ${expired}`).expect(401);
    assert.equal(res.body.error.code, 'TOKEN_EXPIRED');
  });

  it('rejects a token signed with another secret', async () => {
    const forged = jwt.sign({ role: 'super_admin', tv: 0, typ: 'access' }, 'attacker-secret', {
      issuer: env.jwtIssuer,
      audience: env.jwtAudience,
      subject: String(user._id),
    });
    const res = await request(app).get('/api/auth/profile').set('Authorization', `Bearer ${forged}`).expect(401);
    assert.equal(res.body.error.code, 'INVALID_TOKEN');
  });

  it('rejects an unsigned "alg: none" token', async () => {
    const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
    const none = `${b64({ alg: 'none', typ: 'JWT' })}.${b64({ sub: String(user._id), role: 'super_admin', tv: 0, typ: 'access', iss: env.jwtIssuer, aud: env.jwtAudience })}.`;
    await request(app).get('/api/auth/profile').set('Authorization', `Bearer ${none}`).expect(401);
  });

  it('rejects a token with the wrong audience', async () => {
    const t = sign({}, { audience: 'some-other-app' });
    await request(app).get('/api/auth/profile').set('Authorization', `Bearer ${t}`).expect(401);
  });

  it('ignores the role claim inside the token (role is read from the database)', async () => {
    const elevated = sign({ role: 'super_admin' });
    const res = await request(app).get('/api/users').set('Authorization', `Bearer ${elevated}`).expect(403);
    assert.equal(res.body.error.code, 'FORBIDDEN');
  });

  it('rejects a token after the user is disabled', async () => {
    const u = await createUser({ email: 'soon-disabled@test.local' });
    const headers = bearer(u);
    await User.updateOne({ _id: u._id }, { $set: { isActive: false } });
    const res = await request(app).get('/api/auth/profile').set(headers).expect(401);
    assert.equal(res.body.error.code, 'ACCOUNT_DISABLED');
  });
});

describe('refresh tokens and logout', () => {
  it('rotates the refresh token and issues a new access token', async () => {
    await createUser({ email: 'rotate@test.local' });
    const first = await login('rotate@test.local').expect(200);
    const cookieA = refreshCookieFrom(first);

    const res = await request(app).post('/api/auth/refresh').set('Cookie', cookieA).set(CSRF).expect(200);
    const cookieB = refreshCookieFrom(res);
    assert.ok(res.body.data.accessToken);
    assert.ok(cookieB && cookieB !== cookieA);
  });

  it('requires the CSRF header on refresh', async () => {
    await createUser({ email: 'csrf@test.local' });
    const cookie = refreshCookieFrom(await login('csrf@test.local'));
    const res = await request(app).post('/api/auth/refresh').set('Cookie', cookie).expect(403);
    assert.equal(res.body.error.code, 'CSRF_CHECK_FAILED');
  });

  it('allows an immediate duplicate refresh (multi-tab race) without issuing a new cookie', async () => {
    await createUser({ email: 'race@test.local' });
    const cookieA = refreshCookieFrom(await login('race@test.local'));
    await request(app).post('/api/auth/refresh').set('Cookie', cookieA).set(CSRF).expect(200);
    const dup = await request(app).post('/api/auth/refresh').set('Cookie', cookieA).set(CSRF).expect(200);
    assert.equal(refreshCookieFrom(dup), null);
  });

  it('detects reuse of an old refresh token and revokes the whole session family', async () => {
    await createUser({ email: 'reuse@test.local' });
    const cookieA = refreshCookieFrom(await login('reuse@test.local'));
    const rotated = await request(app).post('/api/auth/refresh').set('Cookie', cookieA).set(CSRF).expect(200);
    const cookieB = refreshCookieFrom(rotated);

    // Move token A's rotation time outside the grace window, as if stolen and replayed later.
    const rawA = decodeURIComponent(cookieA.split('=')[1]);
    await RefreshToken.updateOne({ tokenHash: hashToken(rawA) }, { $set: { revokedAt: new Date(Date.now() - 60_000) } });

    const replay = await request(app).post('/api/auth/refresh').set('Cookie', cookieA).set(CSRF).expect(401);
    assert.equal(replay.body.error.code, 'REFRESH_TOKEN_REUSED');
    // The legitimate newer token is revoked too
    await request(app).post('/api/auth/refresh').set('Cookie', cookieB).set(CSRF).expect(401);
  });

  it('logout revokes the refresh token and clears the cookie', async () => {
    await createUser({ email: 'logout@test.local' });
    const cookie = refreshCookieFrom(await login('logout@test.local'));
    const res = await request(app).post('/api/auth/logout').set('Cookie', cookie).set(CSRF).expect(200);
    assert.match(res.headers['set-cookie'].join(';'), /scl_refresh=;/);
    await request(app).post('/api/auth/refresh').set('Cookie', cookie).set(CSRF).expect(401);
  });

  it('logout-all invalidates existing access tokens', async () => {
    const u = await createUser({ email: 'logoutall@test.local' });
    const headers = bearer(u);
    await request(app).post('/api/auth/logout-all').set(headers).expect(200);
    const res = await request(app).get('/api/auth/profile').set(headers).expect(401);
    assert.equal(res.body.error.code, 'SESSION_REVOKED');
  });
});

describe('profile and password change', () => {
  it('updates name and phone but refuses role changes through the profile', async () => {
    const u = await createUser({ role: 'staff', email: 'profile@test.local' });
    const ok = await request(app).put('/api/auth/profile').set(bearer(u)).send({ name: 'New Name', phone: '+91 98765 43210' }).expect(200);
    assert.equal(ok.body.data.name, 'New Name');

    const bad = await request(app).put('/api/auth/profile').set(bearer(u)).send({ role: 'super_admin' }).expect(400);
    assert.equal(bad.body.error.code, 'VALIDATION_ERROR');
    assert.equal((await User.findById(u._id)).role, 'staff');
  });

  it('changes the password, keeps this device signed in and ends other sessions', async () => {
    const u = await createUser({ email: 'changepw@test.local' });
    const oldHeaders = bearer(u);
    const res = await request(app)
      .put('/api/auth/password')
      .set(oldHeaders)
      .send({ currentPassword: TEST_PASSWORD, newPassword: 'Brand-New-Pass-42' })
      .expect(200);
    assert.ok(res.body.data.accessToken);

    await request(app).get('/api/auth/profile').set(oldHeaders).expect(401); // old token revoked
    await request(app).get('/api/auth/profile').set('Authorization', `Bearer ${res.body.data.accessToken}`).expect(200);
    await login('changepw@test.local', 'Brand-New-Pass-42').expect(200);
    await login('changepw@test.local', TEST_PASSWORD).expect(401);
  });

  it('rejects a wrong current password with 400 (not 401)', async () => {
    const u = await createUser({ email: 'wrongcurrent@test.local' });
    const res = await request(app).put('/api/auth/password').set(bearer(u)).send({ currentPassword: 'Nope-12345678', newPassword: 'Brand-New-Pass-42' }).expect(400);
    assert.equal(res.body.error.code, 'INVALID_CURRENT_PASSWORD');
  });

  it('rejects weak new passwords', async () => {
    const u = await createUser({ email: 'weakpw@test.local' });
    const res = await request(app).put('/api/auth/password').set(bearer(u)).send({ currentPassword: TEST_PASSWORD, newPassword: 'short1' }).expect(400);
    assert.equal(res.body.error.code, 'WEAK_PASSWORD');
  });

  it('forces a password change before anything else when mustChangePassword is set', async () => {
    const u = await createUser({ role: 'staff', email: 'mustchange@test.local', mustChangePassword: true });
    const session = await login('mustchange@test.local').expect(200);
    assert.equal(session.body.data.user.mustChangePassword, true);
    const headers = { Authorization: `Bearer ${session.body.data.accessToken}` };

    const blocked = await request(app).get('/api/screens').set(headers).expect(403);
    assert.equal(blocked.body.error.code, 'PASSWORD_CHANGE_REQUIRED');
    await request(app).get('/api/auth/profile').set(headers).expect(200);

    const changed = await request(app).put('/api/auth/password').set(headers).send({ currentPassword: TEST_PASSWORD, newPassword: 'My-Own-Secret-77' }).expect(200);
    await request(app).get('/api/screens').set('Authorization', `Bearer ${changed.body.data.accessToken}`).expect(200);
    assert.equal((await User.findById(u._id)).mustChangePassword, false);
  });
});
```

### `backend/tests/rbac.test.js`

**Purpose:** NEW. Role-based access tests, including approve/publish/emergency permission probes.

```javascript
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import express from 'express';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { PERMISSIONS } from '../src/config/permissions.js';
import { authenticate } from '../src/middleware/authMiddleware.js';
import { errorHandler } from '../src/middleware/errorHandler.js';
import { requirePermission } from '../src/middleware/roleMiddleware.js';
import { AuditLog, User } from '../src/models/index.js';
import { TEST_PASSWORD, bearer, createUser, startDb, stopDb } from './helpers/testUtils.js';

let app;
const u = {};

before(async () => {
  await startDb();
  app = createApp();
  u.admin = await createUser({ role: 'super_admin', email: 'admin@test.local' });
  u.principal = await createUser({ role: 'principal', email: 'principal@test.local' });
  u.staff = await createUser({ role: 'staff', email: 'staff@test.local' });
  u.operator = await createUser({ role: 'led_operator', email: 'operator@test.local' });
  u.viewer = await createUser({ role: 'viewer', email: 'viewer@test.local' });
});
after(stopDb);

const newUser = (over = {}) => ({
  name: 'Created User',
  email: `created.${Math.random().toString(36).slice(2, 8)}@test.local`,
  role: 'staff',
  password: 'Temp-Password-2026',
  ...over,
});

describe('staff trying admin endpoints', () => {
  it('cannot list users', async () => {
    const res = await request(app).get('/api/users').set(bearer(u.staff)).expect(403);
    assert.equal(res.body.error.code, 'FORBIDDEN');
  });

  it('cannot create users via /users or /auth/register', async () => {
    await request(app).post('/api/users').set(bearer(u.staff)).send(newUser()).expect(403);
    await request(app).post('/api/auth/register').set(bearer(u.staff)).send(newUser()).expect(403);
  });

  it('cannot change roles (including its own)', async () => {
    await request(app).put(`/api/users/${u.staff._id}`).set(bearer(u.staff)).send({ role: 'super_admin' }).expect(403);
    assert.equal((await User.findById(u.staff._id)).role, 'staff');
  });

  it('denied attempts are written to the audit log', async () => {
    await new Promise((r) => setTimeout(r, 150)); // let earlier fire-and-forget audit writes land
    const before = await AuditLog.countDocuments({ action: 'access.denied', actor: u.staff._id });
    await request(app).delete(`/api/users/${u.viewer._id}`).set(bearer(u.staff)).expect(403);
    // audit write is fire-and-forget; give it a moment
    await new Promise((r) => setTimeout(r, 100));
    assert.equal(await AuditLog.countDocuments({ action: 'access.denied', actor: u.staff._id }), before + 1);
  });
});

describe('role access to Phase 1 resources', () => {
  for (const role of ['admin', 'principal', 'staff', 'operator']) {
    it(`${role} can read screens and the dashboard`, async () => {
      await request(app).get('/api/screens').set(bearer(u[role])).expect(200);
      await request(app).get('/api/dashboard/summary').set(bearer(u[role])).expect(200);
    });
  }

  it('viewer cannot read screens or the dashboard', async () => {
    await request(app).get('/api/screens').set(bearer(u.viewer)).expect(403);
    await request(app).get('/api/dashboard/summary').set(bearer(u.viewer)).expect(403);
  });

  it('principal cannot list or create users (user management is Super Admin only)', async () => {
    await request(app).get('/api/users').set(bearer(u.principal)).expect(403);
    await request(app).post('/api/users').set(bearer(u.principal)).send(newUser()).expect(403);
  });

  it('the simulator feed stays public (simulated screens only)', async () => {
    await request(app).get('/api/simulator/screens/000000000000000000000000/content').expect(404);
  });
});

describe('Super Admin user management', () => {
  it('creates a user (201) without leaking the password hash', async () => {
    const res = await request(app).post('/api/users').set(bearer(u.admin)).send(newUser({ email: 'new.staff@test.local' })).expect(201);
    assert.equal(res.body.data.email, 'new.staff@test.local');
    assert.equal(res.body.data.mustChangePassword, true);
    assert.ok(!JSON.stringify(res.body).includes('passwordHash'));
    const saved = await User.findOne({ email: 'new.staff@test.local' }).select('+passwordHash');
    assert.notEqual(saved.passwordHash, 'Temp-Password-2026');
    assert.match(saved.passwordHash, /^\$2[aby]\$12\$/);
  });

  it('/auth/register works for the Super Admin', async () => {
    await request(app).post('/api/auth/register').set(bearer(u.admin)).send(newUser()).expect(201);
  });

  it('rejects duplicate emails, weak passwords, invalid roles and unknown fields', async () => {
    const dup = await request(app).post('/api/users').set(bearer(u.admin)).send(newUser({ email: 'staff@test.local' })).expect(409);
    assert.equal(dup.body.error.code, 'CONFLICT');
    const weak = await request(app).post('/api/users').set(bearer(u.admin)).send(newUser({ password: 'password' })).expect(400);
    assert.equal(weak.body.error.code, 'WEAK_PASSWORD');
    await request(app).post('/api/users').set(bearer(u.admin)).send(newUser({ role: 'god_mode' })).expect(400);
    await request(app).post('/api/users').set(bearer(u.admin)).send(newUser({ tokenVersion: 5 })).expect(400);
  });

  it('lists users with pagination and filters', async () => {
    const res = await request(app).get('/api/users?role=principal&limit=5').set(bearer(u.admin)).expect(200);
    assert.ok(res.body.data.every((x) => x.role === 'principal'));
    assert.equal(res.body.meta.limit, 5);
    const search = await request(app).get('/api/users?search=operator@').set(bearer(u.admin)).expect(200);
    assert.equal(search.body.data[0].email, 'operator@test.local');
  });

  it('cannot change its own role or disable itself', async () => {
    const r1 = await request(app).put(`/api/users/${u.admin._id}`).set(bearer(u.admin)).send({ role: 'viewer' }).expect(403);
    assert.equal(r1.body.error.code, 'CANNOT_CHANGE_OWN_ROLE');
    const r2 = await request(app).put(`/api/users/${u.admin._id}`).set(bearer(u.admin)).send({ isActive: false }).expect(403);
    assert.equal(r2.body.error.code, 'CANNOT_DISABLE_SELF');
  });

  it("changing a user's role ends that user's existing sessions immediately", async () => {
    const target = await createUser({ role: 'staff', email: 'promote@test.local' });
    const oldHeaders = bearer(target);
    await request(app).put(`/api/users/${target._id}`).set(bearer(u.admin)).send({ role: 'led_operator' }).expect(200);
    const res = await request(app).get('/api/auth/profile').set(oldHeaders).expect(401);
    assert.equal(res.body.error.code, 'SESSION_REVOKED');
    const login = await request(app).post('/api/auth/login').send({ email: 'promote@test.local', password: TEST_PASSWORD }).expect(200);
    assert.equal(login.body.data.user.role, 'led_operator');
  });

  it('disabling a user blocks their login', async () => {
    const target = await createUser({ email: 'to-disable@test.local' });
    await request(app).put(`/api/users/${target._id}`).set(bearer(u.admin)).send({ isActive: false }).expect(200);
    const res = await request(app).post('/api/auth/login').send({ email: 'to-disable@test.local', password: TEST_PASSWORD }).expect(403);
    assert.equal(res.body.error.code, 'ACCOUNT_DISABLED');
  });

  it('resets a password to a temporary one that must be changed', async () => {
    const target = await createUser({ email: 'reset@test.local' });
    await request(app).post(`/api/users/${target._id}/reset-password`).set(bearer(u.admin)).send({ newPassword: 'Temporary-Pass-99' }).expect(200);
    const login = await request(app).post('/api/auth/login').send({ email: 'reset@test.local', password: 'Temporary-Pass-99' }).expect(200);
    assert.equal(login.body.data.user.mustChangePassword, true);
  });

  it('soft-deletes a user; deleted users cannot log in and cannot delete themselves', async () => {
    const target = await createUser({ email: 'delete-me@test.local' });
    await request(app).delete(`/api/users/${target._id}`).set(bearer(u.admin)).expect(200);
    await request(app).post('/api/auth/login').send({ email: 'delete-me@test.local', password: TEST_PASSWORD }).expect(401);
    const still = await User.findById(target._id).setOptions({ withDeleted: true });
    assert.equal(still.isDeleted, true);
    await request(app).delete(`/api/users/${u.admin._id}`).set(bearer(u.admin)).expect(403);
  });

  it('returns 400 for malformed ids and 404 for unknown users', async () => {
    await request(app).get('/api/users/abc').set(bearer(u.admin)).expect(400);
    await request(app).get('/api/users/000000000000000000000000').set(bearer(u.admin)).expect(404);
  });
});

/**
 * The approval and publishing ENDPOINTS arrive in Phases 3–5. These tests lock in the
 * permission rules they will use, through the real authenticate + requirePermission middleware.
 */
describe('workflow permissions (approve / publish / emergency)', () => {
  const probe = express();
  probe.get('/approve', authenticate, requirePermission(PERMISSIONS.ANN_APPROVE), (_req, res) => res.json({ ok: true }));
  probe.get('/publish', authenticate, requirePermission(PERMISSIONS.ANN_PUBLISH), (_req, res) => res.json({ ok: true }));
  probe.get('/emergency', authenticate, requirePermission(PERMISSIONS.EMERGENCY_AUTHORIZE), (_req, res) => res.json({ ok: true }));
  probe.get('/create', authenticate, requirePermission(PERMISSIONS.ANN_CREATE), (_req, res) => res.json({ ok: true }));
  probe.use(errorHandler);

  const expectations = {
    approve: { admin: 200, principal: 200, staff: 403, operator: 403, viewer: 403 },
    publish: { admin: 200, principal: 403, staff: 403, operator: 200, viewer: 403 },
    emergency: { admin: 200, principal: 200, staff: 403, operator: 403, viewer: 403 },
    create: { admin: 200, principal: 403, staff: 200, operator: 403, viewer: 403 },
  };

  for (const [action, byRole] of Object.entries(expectations)) {
    for (const [role, status] of Object.entries(byRole)) {
      it(`${role} → ${action}: ${status}`, async () => {
        await request(probe).get(`/${action}`).set(bearer(u[role])).expect(status);
      });
    }
  }
});
```

### `backend/tests/permissions.test.js`

**Purpose:** NEW. Permission matrix and password policy unit tests.

```javascript
// Pure unit tests — no database or HTTP.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { ROLE_VALUES } from '../src/config/constants.js';
import { PERMISSIONS as P, hasPermission, permissionsFor } from '../src/config/permissions.js';
import { checkPassword } from '../src/utils/passwordPolicy.js';

describe('permission matrix', () => {
  it('every role has an entry', () => {
    for (const role of ROLE_VALUES) assert.ok(permissionsFor(role).length > 0, role);
  });

  it('super admin has every permission', () => {
    for (const p of Object.values(P)) assert.equal(hasPermission('super_admin', p), true, p);
  });

  it('principal approves and authorizes emergencies but cannot publish or manage users', () => {
    assert.equal(hasPermission('principal', P.ANN_APPROVE), true);
    assert.equal(hasPermission('principal', P.EMERGENCY_AUTHORIZE), true);
    assert.equal(hasPermission('principal', P.REPORTS_READ), true);
    assert.equal(hasPermission('principal', P.SCREENS_READ), true);
    assert.equal(hasPermission('principal', P.ANN_PUBLISH), false);
    assert.equal(hasPermission('principal', P.USERS_MANAGE), false);
  });

  it('staff creates, edits own drafts and submits, but cannot approve or publish', () => {
    for (const p of [P.ANN_CREATE, P.ANN_EDIT_OWN_DRAFT, P.ANN_SUBMIT, P.ANN_READ_OWN]) assert.equal(hasPermission('staff', p), true, p);
    for (const p of [P.ANN_APPROVE, P.ANN_PUBLISH, P.USERS_READ, P.SCREENS_MANAGE]) assert.equal(hasPermission('staff', p), false, p);
  });

  it('LED operator publishes and monitors screens, but cannot approve', () => {
    assert.equal(hasPermission('led_operator', P.ANN_PUBLISH), true);
    assert.equal(hasPermission('led_operator', P.SCREENS_MONITOR), true);
    assert.equal(hasPermission('led_operator', P.ANN_APPROVE), false);
    assert.equal(hasPermission('led_operator', P.ANN_CREATE), false);
  });

  it('viewer can only read published announcements', () => {
    assert.deepEqual(permissionsFor('viewer'), [P.ANN_READ_PUBLISHED]);
  });

  it('unknown roles get nothing', () => {
    assert.equal(hasPermission('hacker', P.ANN_READ_PUBLISHED), false);
    assert.deepEqual(permissionsFor(undefined), []);
  });
});

describe('password policy', () => {
  it('accepts a strong password', () => {
    assert.deepEqual(checkPassword('Campus-Test-2026'), []);
  });

  it('rejects short, letter-only, digit-only and common passwords', () => {
    assert.ok(checkPassword('Ab1').length > 0);
    assert.ok(checkPassword('abcdefghijkl').some((m) => /number/.test(m)));
    assert.ok(checkPassword('123456789012').some((m) => /letter/.test(m)));
    assert.ok(checkPassword('Password123').some((m) => /common/.test(m)));
  });

  it('rejects passwords containing the email name or first name', () => {
    assert.ok(checkPassword('ravikumar2026x', { email: 'ravikumar@college.edu' }).length > 0);
    assert.ok(checkPassword('Teja-is-great-1', { name: 'Teja Reddy' }).length > 0);
  });

  it('rejects passwords over 72 bytes (bcrypt limit)', () => {
    assert.ok(checkPassword(`A1${'x'.repeat(80)}`).some((m) => /72/.test(m)));
  });
});
```

### `backend/tests/api.integration.test.js`

**Purpose:** UPDATED. Phase 1 integration tests now authenticate; adds a 401 check.

```javascript
// Integration tests against an in-memory MongoDB (downloads a MongoDB binary on first run).

import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { Announcement, AuditLog, Campus, Gateway, Screen, User } from '../src/models/index.js';
import { bearer } from './helpers/testUtils.js';

let mongo;
let app;
let auth; // Phase 2: screens and dashboard require authentication
const ids = {};

before(async () => {
  mongo = await MongoMemoryServer.create();
  await mongoose.connect(mongo.getUri());
  app = createApp();

  const campus = await Campus.create({ name: 'Test Campus', code: 'TEST' });
  const gateway = await Gateway.create({ name: 'Sim GW', campus: campus._id, isSimulated: true });
  const author = await User.create({ name: 'Author', email: 'author@test.local', passwordHash: 'x', role: 'staff' });
  const admin = await User.create({ name: 'Admin', email: 'admin@test.local', passwordHash: 'x', role: 'super_admin' });
  auth = bearer(admin);

  const sim = await Screen.create({
    name: 'Sim Screen', code: 'SIM-1', campus: campus._id, gateway: gateway._id, isDemo: true,
    dimensions: { widthPx: 256, heightPx: 64 }, controller: { brand: 'simulated', protocol: 'simulated' },
  });
  const online = await Screen.create({
    name: 'Online Screen', code: 'SIM-2', campus: campus._id, isDemo: true,
    dimensions: { widthPx: 256, heightPx: 64 }, lastHeartbeatAt: new Date(),
  });
  const hw = await Screen.create({
    name: 'Hardware Screen', code: 'HW-1', campus: campus._id, gateway: gateway._id, integrationMode: 'hardware',
    dimensions: { widthPx: 256, heightPx: 64 }, controller: { brand: 'unknown', protocol: 'unknown' },
  });

  await Announcement.create({
    title: 'Published notice', content: { text: 'Hello campus' }, createdBy: author._id,
    status: 'published', publishedAt: new Date(), targetScreens: [sim._id],
  });
  await Announcement.create({
    title: 'Expired notice', content: { text: 'Old' }, createdBy: author._id, status: 'published',
    publishedAt: new Date(Date.now() - 7200e3), expiresAt: new Date(Date.now() - 3600e3), targetScreens: [sim._id],
  });
  await Announcement.create({ title: 'Pending notice', content: { text: 'Wait' }, createdBy: author._id, status: 'pending_approval' });
  await AuditLog.create({ action: 'system.test', entityType: 'System', message: 'test entry' });

  Object.assign(ids, { sim: sim._id, online: online._id, hw: hw._id });
});

after(async () => {
  await mongoose.disconnect();
  await mongo?.stop();
});

describe('Screens API', () => {
  it('lists screens with pagination meta', async () => {
    const res = await request(app).get('/api/screens?limit=2').set(auth).expect(200);
    assert.equal(res.body.data.length, 2);
    assert.equal(res.body.meta.total, 3);
    assert.equal(res.body.meta.totalPages, 2);
  });

  it('derives connection status from heartbeat evidence', async () => {
    const res = await request(app).get('/api/screens?limit=100').set(auth).expect(200);
    const byCode = Object.fromEntries(res.body.data.map((s) => [s.code, s.connectionStatus]));
    assert.equal(byCode['SIM-1'], 'unknown'); // never sent a heartbeat
    assert.equal(byCode['SIM-2'], 'online');
  });

  it('filters by derived status', async () => {
    const res = await request(app).get('/api/screens?status=online').set(auth).expect(200);
    assert.deepEqual(res.body.data.map((s) => s.code), ['SIM-2']);
  });

  it('returns 400 for a malformed id and 404 for a missing one', async () => {
    await request(app).get('/api/screens/not-an-id').set(auth).expect(400);
    await request(app).get(`/api/screens/${new mongoose.Types.ObjectId()}`).set(auth).expect(404);
  });

  it('explains demo status honestly', async () => {
    const res = await request(app).get(`/api/screens/${ids.sim}/status`).set(auth).expect(200);
    assert.equal(res.body.data.isDemo, true);
    assert.equal(res.body.data.connectionStatus, 'unknown');
    assert.match(res.body.data.note, /no physical screen/i);
    assert.equal(res.body.data.displayConfirmationSupported, false);
  });

  it('flags hardware screens whose controller is unidentified', async () => {
    const res = await request(app).get(`/api/screens/${ids.hw}/status`).set(auth).expect(200);
    assert.match(res.body.data.note, /not yet identified/i);
  });
});

describe('Phase 2 protection of Phase 1 routes', () => {
  it('screens and dashboard require a token', async () => {
    await request(app).get('/api/screens').expect(401);
    await request(app).get('/api/dashboard/summary').expect(401);
  });
});

describe('Simulator API', () => {
  it('serves only active published content for simulated screens', async () => {
    const res = await request(app).get(`/api/simulator/screens/${ids.sim}/content`).expect(200);
    assert.equal(res.body.data.mode, 'simulation');
    assert.equal(res.body.data.playlist.length, 1);
    assert.equal(res.body.data.playlist[0].title, 'Published notice');
  });

  it('refuses to simulate hardware screens', async () => {
    const res = await request(app).get(`/api/simulator/screens/${ids.hw}/content`).expect(409);
    assert.equal(res.body.error.code, 'CONFLICT');
  });
});

describe('Dashboard API', () => {
  it('returns aggregated counts', async () => {
    const res = await request(app).get('/api/dashboard/summary').set(auth).expect(200);
    const d = res.body.data;
    assert.equal(d.screens.total, 3);
    assert.equal(d.screens.online, 1);
    assert.equal(d.screens.unknown, 2);
    assert.equal(d.screens.hardware, 1);
    assert.equal(d.announcements.total, 3);
    assert.equal(d.announcements.pendingApproval, 1);
    assert.equal(d.announcements.published, 2);
    assert.equal(d.systemHealth.database, 'connected');
    assert.equal(d.recentActivity[0].actor.name, 'System');
  });
});

describe('Append-only logs', () => {
  it('blocks updates to audit logs', async () => {
    await assert.rejects(() => AuditLog.updateMany({}, { message: 'tampered' }), /append-only/);
  });
});
```

### `backend/tests/health.test.js`

**Purpose:** UPDATED. Adds a login-without-database (503) check.

```javascript
// Runs WITHOUT MongoDB: verifies the API degrades gracefully when the database is down.

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import request from 'supertest';
import { createApp } from '../src/app.js';

const app = createApp();

describe('API without database', () => {
  it('GET /api/health reports degraded status and disconnected database', async () => {
    const res = await request(app).get('/api/health').expect(200);
    assert.equal(res.body.success, true);
    assert.equal(res.body.data.api, 'up');
    assert.equal(res.body.data.database, 'disconnected');
    assert.equal(res.body.data.status, 'degraded');
  });

  it('DB-backed routes return 503 instead of hanging', async () => {
    const res = await request(app).get('/api/screens').expect(503);
    assert.equal(res.body.success, false);
    assert.equal(res.body.error.code, 'SERVICE_UNAVAILABLE');
  });

  it('login returns 503 (not a crash or a false "invalid password") when the DB is down', async () => {
    const res = await request(app).post('/api/auth/login').send({ email: 'a@test.local', password: 'x' }).expect(503);
    assert.equal(res.body.error.code, 'SERVICE_UNAVAILABLE');
  });

  it('unknown routes return a consistent 404 envelope', async () => {
    const res = await request(app).get('/api/does-not-exist').expect(404);
    assert.deepEqual(Object.keys(res.body).sort(), ['error', 'success']);
    assert.equal(res.body.error.code, 'NOT_FOUND');
  });

  it('sets secure headers via helmet', async () => {
    const res = await request(app).get('/api/health');
    assert.equal(res.headers['x-content-type-options'], 'nosniff');
    assert.equal(res.headers['x-powered-by'], undefined);
  });

  it('blocks disallowed CORS origins', async () => {
    const res = await request(app).get('/api/health').set('Origin', 'https://evil.example.com');
    assert.equal(res.status, 403);
    assert.equal(res.body.error.code, 'CORS_BLOCKED');
  });

  it('rejects malformed JSON bodies with 400', async () => {
    const res = await request(app)
      .post('/api/health')
      .set('Content-Type', 'application/json')
      .send('{"broken":');
    assert.equal(res.status, 400);
  });
});
```

---

## Frontend — auth core

### `frontend/src/auth/tokenStore.js`

**Purpose:** NEW. Keeps the access token in memory only, plus the session-expired event.

```javascript
/**
 * The access token lives ONLY in memory (never localStorage/sessionStorage), so an XSS bug
 * cannot read a long-lived credential. After a page reload the app gets a new access token
 * from the httpOnly refresh cookie via POST /api/auth/refresh.
 */
let accessToken = null;

export const tokenStore = {
  get: () => accessToken,
  set: (token) => {
    accessToken = token || null;
  },
  clear: () => {
    accessToken = null;
  },
};

/** Fired when the session can no longer be renewed; AuthProvider listens for it. */
export const SESSION_EXPIRED_EVENT = 'auth:session-expired';

export function notifySessionExpired(reason) {
  window.dispatchEvent(new CustomEvent(SESSION_EXPIRED_EVENT, { detail: { reason } }));
}
```

### `frontend/src/auth/AuthContext.js`

**Purpose:** NEW. React context object.

```javascript
import { createContext } from 'react';

/**
 * Value shape:
 * {
 *   status: 'loading' | 'authenticated' | 'anonymous',
 *   user, sessionMessage,
 *   login(email, password), logout(), logoutAll(), setUser(user),
 *   applySession(session), can(permission | permission[])
 * }
 */
export const AuthContext = createContext(null);
```

### `frontend/src/auth/AuthProvider.jsx`

**Purpose:** NEW. Restores the session on load; login, logout, logout-all; can(permission).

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

export function AuthProvider({ children }) {
  const [status, setStatus] = useState('loading');
  const [user, setUser] = useState(null);
  const [sessionMessage, setSessionMessage] = useState('');

  const applySession = useCallback((session) => {
    tokenStore.set(session.accessToken);
    setUser(session.user);
    setStatus('authenticated');
    setSessionMessage('');
  }, []);

  const clearSession = useCallback((message = '') => {
    tokenStore.clear();
    setUser(null);
    setStatus('anonymous');
    setSessionMessage(message);
  }, []);

  // On first load, try to resume the session from the httpOnly refresh cookie.
  useEffect(() => {
    let cancelled = false;
    refreshSession()
      .then((session) => !cancelled && applySession(session))
      .catch(() => !cancelled && clearSession());
    return () => {
      cancelled = true;
    };
  }, [applySession, clearSession]);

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

  const logout = useCallback(async () => {
    try {
      await authApi.logout();
    } catch {
      // Even if the server is unreachable, forget the session locally.
    }
    clearSession('You have been signed out.');
  }, [clearSession]);

  const logoutAll = useCallback(async () => {
    await authApi.logoutAll();
    clearSession('You have been signed out on all devices.');
  }, [clearSession]);

  const can = useCallback(
    (perm) => {
      if (!user?.permissions) return false;
      const list = Array.isArray(perm) ? perm : [perm];
      return list.every((p) => user.permissions.includes(p));
    },
    [user],
  );

  const value = useMemo(
    () => ({ status, user, sessionMessage, login, logout, logoutAll, setUser, applySession, can }),
    [status, user, sessionMessage, login, logout, logoutAll, applySession, can],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
```

### `frontend/src/auth/useAuth.js`

**Purpose:** NEW. Hook to read the auth context.

```javascript
import { useContext } from 'react';
import { AuthContext } from './AuthContext.js';

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}
```

### `frontend/src/auth/permissions.js`

**Purpose:** NEW. Permission names and role labels for the UI (the server stays authoritative).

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
  ANN_READ_PUBLISHED: 'announcements:read_published',
  ANN_CREATE: 'announcements:create',
  ANN_APPROVE: 'announcements:approve',
  ANN_PUBLISH: 'announcements:publish',
  EMERGENCY_AUTHORIZE: 'emergency:authorize',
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

### `frontend/src/api/client.js`

**Purpose:** UPDATED. Bearer header, cookies, CSRF header, single-flight refresh on TOKEN_EXPIRED, get/post/put/del helpers.

```javascript
import axios from 'axios';
import { notifySessionExpired, tokenStore } from '../auth/tokenStore.js';

export const API_BASE_URL = import.meta.env.VITE_API_URL || '/api';

const COMMON = {
  baseURL: API_BASE_URL,
  timeout: 15000,
  withCredentials: true, // send the httpOnly refresh cookie to /api/auth/*
  headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'XMLHttpRequest' },
};

export const api = axios.create(COMMON);
// Separate instance without interceptors, used only to refresh (avoids recursion).
const refreshClient = axios.create(COMMON);

/**
 * Normalise every failure into { status, code, message, details } so pages can show
 * a consistent error state. Distinguishes "backend unreachable" from API errors.
 */
export function toApiError(err) {
  if (err?.response) {
    const body = err.response.data;
    return {
      status: err.response.status,
      code: body?.error?.code || 'HTTP_ERROR',
      message: body?.error?.message || `Request failed with status ${err.response.status}`,
      details: body?.error?.details,
    };
  }
  if (err?.code === 'ECONNABORTED') {
    return { status: 0, code: 'TIMEOUT', message: 'The server took too long to respond.' };
  }
  if (err?.code === 'ERR_CANCELED') return { status: 0, code: 'ERR_CANCELED', message: 'Request cancelled' };
  return {
    status: 0,
    code: 'NETWORK_ERROR',
    message: 'Cannot reach the server. Check that the backend is running and you are online.',
  };
}

// ---- refresh (single-flight: concurrent 401s share one refresh request) ----
let refreshPromise = null;

/** Returns the session ({ accessToken, user, ... }) or throws a normalised error. */
export function refreshSession() {
  if (!refreshPromise) {
    refreshPromise = refreshClient
      .post('/auth/refresh')
      .then((res) => {
        tokenStore.set(res.data.data.accessToken);
        return res.data.data;
      })
      .catch((err) => {
        tokenStore.clear();
        throw toApiError(err);
      })
      .finally(() => {
        refreshPromise = null;
      });
  }
  return refreshPromise;
}

api.interceptors.request.use((config) => {
  const token = tokenStore.get();
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

const SESSION_DEAD = new Set(['SESSION_REVOKED', 'ACCOUNT_DISABLED', 'INVALID_TOKEN']);

api.interceptors.response.use(
  (res) => res,
  async (err) => {
    const original = err.config;
    const code = err.response?.data?.error?.code;
    if (err.response?.status === 401 && code === 'TOKEN_EXPIRED' && original && !original._retried) {
      original._retried = true;
      try {
        await refreshSession();
        original.headers.Authorization = `Bearer ${tokenStore.get()}`;
        return api(original);
      } catch (refreshErr) {
        notifySessionExpired(refreshErr.code);
        return Promise.reject(err);
      }
    }
    if (err.response?.status === 401 && SESSION_DEAD.has(code)) {
      tokenStore.clear();
      notifySessionExpired(code);
    }
    return Promise.reject(err);
  },
);

/** Unwrap the { success, data, meta } envelope and normalise errors. */
async function call(method, url, body, config) {
  try {
    const res = await api.request({ method, url, data: body, ...config });
    return { data: res.data.data, meta: res.data.meta };
  } catch (err) {
    throw toApiError(err);
  }
}

export const get = (url, config) => call('get', url, undefined, config);
export const post = (url, body, config) => call('post', url, body, config);
export const put = (url, body, config) => call('put', url, body, config);
export const del = (url, config) => call('delete', url, undefined, config);
```

### `frontend/src/api/endpoints.js`

**Purpose:** UPDATED. Adds authApi and usersApi.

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

export const dashboardApi = {
  summary: (config) => get('/dashboard/summary', config),
};

export const screensApi = {
  list: (params = {}, config = {}) => get('/screens', { ...config, params }),
  get: (id, config) => get(`/screens/${id}`, config),
  status: (id, config) => get(`/screens/${id}/status`, config),
};

export const simulatorApi = {
  content: (screenId, config) => get(`/simulator/screens/${screenId}/content`, config),
};
```

---

## Frontend — components and pages

### `frontend/src/components/auth/ProtectedRoute.jsx`

**Purpose:** NEW. Route guard: session loading, sign-in redirect, forced password change, permission check.

```jsx
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../../auth/useAuth.js';
import ForbiddenPage from '../../pages/ForbiddenPage.jsx';
import { LoadingState } from '../ui/States.jsx';

/**
 * Guards routes in the UI:
 *  - while the session is being restored → spinner
 *  - not signed in                       → /login (remembers where you were going)
 *  - password change pending             → /profile
 *  - missing permission                  → 403 page
 * The backend enforces the same rules; this only keeps the UI consistent.
 */
export default function ProtectedRoute({ permission, children }) {
  const { status, user, can } = useAuth();
  const location = useLocation();

  if (status === 'loading') {
    return (
      <div className="flex h-full items-center justify-center">
        <LoadingState label="Checking your session…" />
      </div>
    );
  }

  if (status !== 'authenticated') {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }

  if (user?.mustChangePassword && location.pathname !== '/profile') {
    return <Navigate to="/profile" replace state={{ forcePasswordChange: true }} />;
  }

  if (permission && !can(permission)) {
    return <ForbiddenPage />;
  }

  return children ?? <Outlet />;
}
```

### `frontend/src/components/ui/Form.jsx`

**Purpose:** NEW. Field, inputs, password input with show/hide, notices, buttons, error mapping.

```jsx
import { CheckCircle2, Eye, EyeOff, XCircle } from 'lucide-react';
import { useState } from 'react';

export const inputCls =
  'w-full rounded-lg border bg-white px-3 py-2.5 text-sm outline-none transition focus:ring-2 disabled:bg-slate-50 disabled:text-slate-500';

const borderCls = (error) =>
  error ? 'border-red-300 focus:border-red-500 focus:ring-red-100' : 'border-slate-200 focus:border-navy-500 focus:ring-navy-100';

export function Field({ label, error, hint, children, htmlFor }) {
  return (
    <div className="grid gap-1">
      {label && (
        <label htmlFor={htmlFor} className="text-sm font-medium text-slate-700">
          {label}
        </label>
      )}
      {children}
      {error ? (
        <p className="text-xs font-medium text-red-600" role="alert">
          {error}
        </p>
      ) : hint ? (
        <p className="text-xs text-slate-500">{hint}</p>
      ) : null}
    </div>
  );
}

export function TextInput({ error, className = '', ...props }) {
  return <input {...props} aria-invalid={Boolean(error)} className={`${inputCls} ${borderCls(error)} ${className}`} />;
}

export function SelectInput({ error, className = '', children, ...props }) {
  return (
    <select {...props} aria-invalid={Boolean(error)} className={`${inputCls} ${borderCls(error)} ${className}`}>
      {children}
    </select>
  );
}

export function PasswordInput({ error, ...props }) {
  const [show, setShow] = useState(false);
  return (
    <div className="relative">
      <input
        {...props}
        type={show ? 'text' : 'password'}
        aria-invalid={Boolean(error)}
        className={`${inputCls} ${borderCls(error)} pr-10`}
      />
      <button
        type="button"
        onClick={() => setShow((s) => !s)}
        className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-slate-400 hover:text-slate-600"
        aria-label={show ? 'Hide password' : 'Show password'}
      >
        {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
      </button>
    </div>
  );
}

/** Success / error banner for form results. */
export function Notice({ type = 'success', children, onClose }) {
  if (!children) return null;
  const ok = type === 'success';
  const Icon = ok ? CheckCircle2 : XCircle;
  return (
    <div
      role={ok ? 'status' : 'alert'}
      className={`flex items-start gap-2 rounded-lg px-3 py-2.5 text-sm ring-1 ${
        ok ? 'bg-emerald-50 text-emerald-800 ring-emerald-200' : 'bg-red-50 text-red-800 ring-red-200'
      }`}
    >
      <Icon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
      <div className="flex-1">{children}</div>
      {onClose && (
        <button type="button" onClick={onClose} className="text-xs font-medium opacity-70 hover:opacity-100">
          Dismiss
        </button>
      )}
    </div>
  );
}

export function Button({ variant = 'primary', loading = false, children, className = '', ...props }) {
  const styles = {
    primary: 'bg-navy-900 text-white hover:bg-navy-800',
    secondary: 'bg-white text-slate-700 ring-1 ring-slate-200 hover:bg-slate-50',
    danger: 'bg-red-600 text-white hover:bg-red-700',
    ghost: 'text-navy-700 hover:bg-navy-50',
  };
  return (
    <button
      {...props}
      disabled={loading || props.disabled}
      className={`inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-sm font-medium transition disabled:cursor-not-allowed disabled:opacity-60 ${styles[variant]} ${className}`}
    >
      {loading && <span className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" aria-hidden />}
      {children}
    </button>
  );
}

/** Map API validation details [{field, message}] to { field: message }. */
export function fieldErrors(apiError) {
  const out = {};
  for (const d of apiError?.details || []) {
    if (d.field && !out[d.field]) out[d.field] = d.message;
  }
  return out;
}

export const PASSWORD_HINT = 'At least 10 characters with letters and numbers. Avoid your name or email.';

/** Client-side mirror of the server password policy (server is authoritative). */
export function clientPasswordProblems(pw) {
  const problems = [];
  if (pw.length < 10) problems.push('Use at least 10 characters');
  if (!/[A-Za-z]/.test(pw)) problems.push('Include a letter');
  if (!/\d/.test(pw)) problems.push('Include a number');
  if (new TextEncoder().encode(pw).length > 72) problems.push('Too long');
  return problems;
}
```

### `frontend/src/components/ui/Dialog.jsx`

**Purpose:** NEW. Accessible modal (bottom sheet on phones).

```jsx
import { X } from 'lucide-react';
import { useEffect, useRef } from 'react';

/** Accessible modal: full-height sheet on phones, centred card on larger screens. */
export default function Dialog({ open, title, onClose, children, footer }) {
  const ref = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => e.key === 'Escape' && onClose?.();
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    ref.current?.querySelector('input,select,textarea,button')?.focus();
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 sm:items-center sm:p-4" onMouseDown={onClose}>
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onMouseDown={(e) => e.stopPropagation()}
        className="flex max-h-[92vh] w-full flex-col rounded-t-2xl bg-white shadow-xl sm:max-w-lg sm:rounded-2xl"
      >
        <header className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <h2 className="text-base font-semibold text-slate-900">{title}</h2>
          <button type="button" onClick={onClose} className="rounded p-1 text-slate-400 hover:text-slate-600" aria-label="Close">
            <X className="h-5 w-5" />
          </button>
        </header>
        <div className="overflow-y-auto px-5 py-4">{children}</div>
        {footer && <footer className="pb-safe flex justify-end gap-2 border-t border-slate-100 px-5 py-3">{footer}</footer>}
      </div>
    </div>
  );
}
```

### `frontend/src/components/layout/AppLayout.jsx`

**Purpose:** UPDATED. Role-based sidebar and bottom navigation, user chip, sign out.

```jsx
import { LayoutDashboard, LogOut, Megaphone, Monitor, MonitorPlay, UserCircle2, Users } from 'lucide-react';
import { useState } from 'react';
import { NavLink, Outlet } from 'react-router-dom';
import { PERM, roleLabel } from '../../auth/permissions.js';
import { useAuth } from '../../auth/useAuth.js';

/**
 * Navigation is filtered by the permissions the SERVER reports for the user.
 * Hiding a link is only a convenience — every API call is authorised again on the backend.
 */
const NAV = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true, perm: PERM.DASHBOARD_READ, mobile: true },
  { to: '/announcements', label: 'Announcements', icon: Megaphone, perm: PERM.ANN_READ_PUBLISHED, mobile: true },
  { to: '/screens', label: 'Screens', icon: Monitor, perm: PERM.SCREENS_READ, mobile: true },
  { to: '/simulator', label: 'LED Simulator', icon: MonitorPlay, perm: PERM.SIMULATOR_VIEW },
  { to: '/users', label: 'Users', icon: Users, perm: PERM.USERS_READ },
  { to: '/profile', label: 'Profile', icon: UserCircle2, mobile: true },
];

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
  const [signingOut, setSigningOut] = useState(false);
  const items = NAV.filter((i) => !i.perm || can(i.perm));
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

### `frontend/src/pages/LoginPage.jsx`

**Purpose:** NEW. Sign-in page with validation and clear error messages.

```jsx
import { LogIn, MonitorPlay } from 'lucide-react';
import { useState } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/useAuth.js';
import { Button, Field, Notice, PasswordInput, TextInput, fieldErrors } from '../components/ui/Form.jsx';
import { LoadingState } from '../components/ui/States.jsx';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const MESSAGES = {
  INVALID_CREDENTIALS: 'Invalid email or password.',
  ACCOUNT_LOCKED: null, // use server message (includes minutes)
  ACCOUNT_DISABLED: null,
  RATE_LIMITED: null,
  NETWORK_ERROR: 'Cannot reach the server. Check your connection and that the backend is running.',
  SERVICE_UNAVAILABLE: 'The system is temporarily unavailable (database offline). Please try again shortly.',
};

export default function LoginPage() {
  const { status, login, sessionMessage } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  if (status === 'loading') return <LoadingState label="Checking your session…" />;
  if (status === 'authenticated') return <Navigate to={location.state?.from?.pathname || '/'} replace />;

  const validate = () => {
    const e = {};
    if (!email.trim()) e.email = 'Email is required';
    else if (!EMAIL_RE.test(email.trim())) e.email = 'Enter a valid email address';
    if (!password) e.password = 'Password is required';
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const onSubmit = async (ev) => {
    ev.preventDefault();
    setFormError('');
    if (!validate()) return;
    setSubmitting(true);
    try {
      const user = await login(email.trim(), password);
      const to = user.mustChangePassword ? '/profile' : location.state?.from?.pathname || '/';
      navigate(to, { replace: true });
    } catch (err) {
      setErrors(fieldErrors(err));
      setFormError(MESSAGES[err.code] ?? err.message);
      setPassword('');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-full items-center justify-center bg-navy-900 px-4 py-10">
      <div className="w-full max-w-sm">
        <div className="mb-6 text-center text-white">
          <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-white/10">
            <MonitorPlay className="h-7 w-7 text-amber-300" aria-hidden />
          </div>
          <h1 className="text-2xl font-bold">Campus LED</h1>
          <p className="mt-1 text-sm text-navy-200">One Mobile. Every Campus Screen. Instant Communication.</p>
        </div>

        <form onSubmit={onSubmit} noValidate className="space-y-4 rounded-2xl bg-white p-6 shadow-xl">
          <h2 className="text-lg font-semibold text-slate-900">Sign in</h2>

          {sessionMessage && !formError && <Notice type="success">{sessionMessage}</Notice>}
          <Notice type="error">{formError}</Notice>

          <Field label="Email" htmlFor="email" error={errors.email}>
            <TextInput
              id="email"
              type="email"
              inputMode="email"
              autoComplete="username"
              autoCapitalize="none"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              error={errors.email}
              placeholder="you@college.edu"
            />
          </Field>

          <Field label="Password" htmlFor="password" error={errors.password}>
            <PasswordInput
              id="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              error={errors.password}
            />
          </Field>

          <Button type="submit" loading={submitting} className="w-full">
            {!submitting && <LogIn className="h-4 w-4" aria-hidden />} Sign in
          </Button>

          <p className="text-center text-xs text-slate-500">
            Accounts are created by the system administrator. Forgot your password? Ask your administrator to reset it.
          </p>
        </form>
      </div>
    </div>
  );
}
```

### `frontend/src/pages/ProfilePage.jsx`

**Purpose:** NEW. Profile edit, password change (including forced), permissions list, sign out and sign out everywhere.

```jsx
import { KeyRound, LogOut, MonitorSmartphone, ShieldCheck, Users } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { authApi } from '../api/endpoints.js';
import { PERM, roleLabel } from '../auth/permissions.js';
import { useAuth } from '../auth/useAuth.js';
import { Card } from '../components/ui/Card.jsx';
import {
  Button,
  Field,
  Notice,
  PASSWORD_HINT,
  PasswordInput,
  TextInput,
  clientPasswordProblems,
  fieldErrors,
} from '../components/ui/Form.jsx';
import StatusBadge from '../components/ui/StatusBadge.jsx';
import { formatDateTime, humanize } from '../utils/format.js';

function ProfileForm() {
  const { user, setUser } = useAuth();
  const [name, setName] = useState(user.name);
  const [phone, setPhone] = useState(user.phone || '');
  const [errors, setErrors] = useState({});
  const [notice, setNotice] = useState(null);
  const [saving, setSaving] = useState(false);

  const dirty = name !== user.name || phone !== (user.phone || '');

  const onSubmit = async (e) => {
    e.preventDefault();
    setNotice(null);
    const errs = {};
    if (name.trim().length < 2) errs.name = 'Name must be at least 2 characters';
    if (phone && !/^[+\d][\d\s-]*$/.test(phone.trim())) errs.phone = 'Digits, spaces, "-" and a leading "+" only';
    setErrors(errs);
    if (Object.keys(errs).length) return;

    setSaving(true);
    try {
      const { data } = await authApi.updateProfile({ name: name.trim(), phone: phone.trim() });
      setUser(data);
      setNotice({ type: 'success', text: 'Profile updated.' });
    } catch (err) {
      setErrors(fieldErrors(err));
      setNotice({ type: 'error', text: err.message });
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={onSubmit} className="space-y-3" noValidate>
      {notice && <Notice type={notice.type} onClose={() => setNotice(null)}>{notice.text}</Notice>}
      <Field label="Full name" htmlFor="pf-name" error={errors.name}>
        <TextInput id="pf-name" value={name} onChange={(e) => setName(e.target.value)} error={errors.name} autoComplete="name" />
      </Field>
      <Field label="Phone" htmlFor="pf-phone" error={errors.phone}>
        <TextInput id="pf-phone" type="tel" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} error={errors.phone} autoComplete="tel" />
      </Field>
      <Field label="Email" hint="Only the administrator can change your email or role.">
        <TextInput value={user.email} disabled />
      </Field>
      <Button type="submit" loading={saving} disabled={!dirty}>
        Save changes
      </Button>
    </form>
  );
}

function ChangePasswordForm({ forced }) {
  const { applySession } = useAuth();
  const [form, setForm] = useState({ currentPassword: '', newPassword: '', confirm: '' });
  const [errors, setErrors] = useState({});
  const [notice, setNotice] = useState(null);
  const [saving, setSaving] = useState(false);

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const onSubmit = async (e) => {
    e.preventDefault();
    setNotice(null);
    const errs = {};
    if (!form.currentPassword) errs.currentPassword = 'Enter your current password';
    const problems = clientPasswordProblems(form.newPassword);
    if (problems.length) errs.newPassword = problems.join(' · ');
    else if (form.newPassword === form.currentPassword) errs.newPassword = 'Choose a different password';
    if (form.confirm !== form.newPassword) errs.confirm = 'Passwords do not match';
    setErrors(errs);
    if (Object.keys(errs).length) return;

    setSaving(true);
    try {
      const { data } = await authApi.changePassword(form.currentPassword, form.newPassword);
      applySession(data); // new tokens; other devices are signed out
      setForm({ currentPassword: '', newPassword: '', confirm: '' });
      setNotice({ type: 'success', text: 'Password changed. You have been signed out on your other devices.' });
    } catch (err) {
      setErrors(fieldErrors(err));
      setNotice({ type: 'error', text: err.message });
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={onSubmit} className="space-y-3" noValidate>
      {forced && (
        <Notice type="error">Your administrator set a temporary password. Choose your own password to continue.</Notice>
      )}
      {notice && <Notice type={notice.type} onClose={() => setNotice(null)}>{notice.text}</Notice>}
      <Field label="Current password" htmlFor="cp-current" error={errors.currentPassword}>
        <PasswordInput id="cp-current" autoComplete="current-password" value={form.currentPassword} onChange={set('currentPassword')} error={errors.currentPassword} />
      </Field>
      <Field label="New password" htmlFor="cp-new" error={errors.newPassword} hint={PASSWORD_HINT}>
        <PasswordInput id="cp-new" autoComplete="new-password" value={form.newPassword} onChange={set('newPassword')} error={errors.newPassword} />
      </Field>
      <Field label="Confirm new password" htmlFor="cp-confirm" error={errors.confirm}>
        <PasswordInput id="cp-confirm" autoComplete="new-password" value={form.confirm} onChange={set('confirm')} error={errors.confirm} />
      </Field>
      <Button type="submit" loading={saving}>
        <KeyRound className="h-4 w-4" aria-hidden /> Change password
      </Button>
    </form>
  );
}

export default function ProfilePage() {
  const { user, logout, logoutAll, can } = useAuth();
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');

  const run = (kind, fn) => async () => {
    setBusy(kind);
    setError('');
    try {
      await fn();
    } catch (err) {
      setError(err.message || 'Something went wrong');
      setBusy('');
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold text-slate-900 sm:text-2xl">My profile</h1>
        <p className="text-sm text-slate-500">Your account, password and sessions</p>
      </div>

      <Card>
        <div className="flex flex-wrap items-center gap-4">
          <div className="flex h-14 w-14 items-center justify-center rounded-full bg-navy-900 text-xl font-bold text-white">
            {user.name?.charAt(0).toUpperCase()}
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-lg font-semibold text-slate-900">{user.name}</p>
            <p className="truncate text-sm text-slate-500">{user.email}</p>
            <div className="mt-1 flex flex-wrap gap-1.5">
              <StatusBadge status="hardware" label={roleLabel(user.role)} />
              {user.department?.code && <StatusBadge status="unknown" label={user.department.code} />}
            </div>
          </div>
        </div>
        <p className="mt-3 text-xs text-slate-500">Last sign-in: {formatDateTime(user.lastLoginAt)}</p>
      </Card>

      {user.mustChangePassword ? (
        <Card title="Change your password">
          <ChangePasswordForm forced />
        </Card>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card title="Account details">
            <ProfileForm />
          </Card>
          <Card title="Change password">
            <ChangePasswordForm />
          </Card>
        </div>
      )}

      <Card title="What your role can do" action={<ShieldCheck className="h-4 w-4 text-slate-400" aria-hidden />}>
        <ul className="flex flex-wrap gap-1.5">
          {user.permissions?.map((p) => (
            <li key={p} className="rounded-full bg-slate-100 px-2.5 py-1 text-xs text-slate-700">
              {humanize(p.replace(':', ' · '))}
            </li>
          ))}
        </ul>
      </Card>

      {can(PERM.USERS_READ) && (
        <Link
          to="/users"
          className="flex items-center gap-3 rounded-2xl bg-white p-4 text-sm font-medium text-navy-700 shadow-sm ring-1 ring-slate-200/70 hover:ring-navy-200 md:hidden"
        >
          <Users className="h-5 w-5" aria-hidden /> Manage users
        </Link>
      )}

      <Card title="Sessions">
        {error && <Notice type="error">{error}</Notice>}
        <div className="mt-2 flex flex-col gap-2 sm:flex-row">
          <Button variant="secondary" loading={busy === 'logout'} onClick={run('logout', logout)}>
            <LogOut className="h-4 w-4" aria-hidden /> Sign out
          </Button>
          <Button variant="danger" loading={busy === 'all'} onClick={run('all', logoutAll)}>
            <MonitorSmartphone className="h-4 w-4" aria-hidden /> Sign out of all devices
          </Button>
        </div>
      </Card>
    </div>
  );
}
```

### `frontend/src/pages/UsersPage.jsx`

**Purpose:** NEW. User management: search/filter, add, edit role/status, reset password, delete.

```jsx
import { KeyRound, Pencil, Search, Trash2, UserPlus, Users } from 'lucide-react';
import { useEffect, useState } from 'react';
import { usersApi } from '../api/endpoints.js';
import { PERM, ROLE_OPTIONS, roleLabel } from '../auth/permissions.js';
import { useAuth } from '../auth/useAuth.js';
import Dialog from '../components/ui/Dialog.jsx';
import {
  Button,
  Field,
  Notice,
  PASSWORD_HINT,
  PasswordInput,
  SelectInput,
  TextInput,
  clientPasswordProblems,
  fieldErrors,
} from '../components/ui/Form.jsx';
import { EmptyState, ErrorState, LoadingState } from '../components/ui/States.jsx';
import StatusBadge from '../components/ui/StatusBadge.jsx';
import { useApi } from '../hooks/useApi.js';
import { timeAgo } from '../utils/format.js';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function useDebounced(value, ms = 300) {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}

// ------------------------------------------------------------------ create / edit
function UserFormDialog({ open, mode, initial, isSelf, onClose, onSaved }) {
  const blank = { name: '', email: '', role: 'staff', phone: '', password: '', isActive: true };
  const [form, setForm] = useState(blank);
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setForm(initial ? { ...blank, ...initial, phone: initial.phone || '', password: '' } : blank);
    setErrors({});
    setFormError('');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initial]);

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }));

  const submit = async () => {
    const errs = {};
    if (form.name.trim().length < 2) errs.name = 'Name must be at least 2 characters';
    if (!EMAIL_RE.test(form.email.trim())) errs.email = 'Enter a valid email address';
    if (mode === 'create') {
      const p = clientPasswordProblems(form.password);
      if (p.length) errs.password = p.join(' · ');
    }
    setErrors(errs);
    if (Object.keys(errs).length) return;

    setSaving(true);
    setFormError('');
    try {
      if (mode === 'create') {
        await usersApi.create({
          name: form.name.trim(),
          email: form.email.trim(),
          role: form.role,
          phone: form.phone.trim() || undefined,
          password: form.password,
          mustChangePassword: true,
        });
      } else {
        const body = { name: form.name.trim(), email: form.email.trim(), phone: form.phone.trim() };
        if (!isSelf) {
          body.role = form.role;
          body.isActive = form.isActive;
        }
        await usersApi.update(initial._id, body);
      }
      onSaved(mode === 'create' ? `User ${form.email.trim()} created. They must change the temporary password at first sign-in.` : 'User updated.');
    } catch (err) {
      setErrors(fieldErrors(err));
      setFormError(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog
      open={open}
      title={mode === 'create' ? 'Add user' : 'Edit user'}
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button loading={saving} onClick={submit}>{mode === 'create' ? 'Create user' : 'Save'}</Button>
        </>
      }
    >
      <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); submit(); }} noValidate>
        <Notice type="error">{formError}</Notice>
        <Field label="Full name" htmlFor="uf-name" error={errors.name}>
          <TextInput id="uf-name" value={form.name} onChange={set('name')} error={errors.name} />
        </Field>
        <Field label="Email" htmlFor="uf-email" error={errors.email}>
          <TextInput id="uf-email" type="email" autoCapitalize="none" value={form.email} onChange={set('email')} error={errors.email} />
        </Field>
        <Field label="Role" htmlFor="uf-role" error={errors.role} hint={isSelf ? 'You cannot change your own role.' : undefined}>
          <SelectInput id="uf-role" value={form.role} onChange={set('role')} disabled={isSelf} error={errors.role}>
            {ROLE_OPTIONS.map((r) => (
              <option key={r.value} value={r.value}>{r.label}</option>
            ))}
          </SelectInput>
        </Field>
        <Field label="Phone (optional)" htmlFor="uf-phone" error={errors.phone}>
          <TextInput id="uf-phone" type="tel" value={form.phone} onChange={set('phone')} error={errors.phone} />
        </Field>
        {mode === 'create' && (
          <Field label="Temporary password" htmlFor="uf-pw" error={errors.password} hint={`${PASSWORD_HINT} The user must change it at first sign-in.`}>
            <PasswordInput id="uf-pw" autoComplete="new-password" value={form.password} onChange={set('password')} error={errors.password} />
          </Field>
        )}
        {mode === 'edit' && !isSelf && (
          <label className="flex items-center gap-2 text-sm text-slate-700">
            <input type="checkbox" checked={form.isActive} onChange={set('isActive')} className="h-4 w-4 rounded border-slate-300" />
            Account active (unchecking signs the user out everywhere)
          </label>
        )}
        <button type="submit" hidden />
      </form>
    </Dialog>
  );
}

// ------------------------------------------------------------------ reset password
function ResetPasswordDialog({ user, onClose, onDone }) {
  const [pw, setPw] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setPw('');
    setError('');
  }, [user]);

  const submit = async () => {
    const p = clientPasswordProblems(pw);
    if (p.length) return setError(p.join(' · '));
    setSaving(true);
    try {
      await usersApi.resetPassword(user._id, pw);
      onDone(`Temporary password set for ${user.email}. Share it securely; they must change it at sign-in.`);
    } catch (err) {
      setError(fieldErrors(err).newPassword || err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog
      open={Boolean(user)}
      title="Reset password"
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button loading={saving} onClick={submit}>Set temporary password</Button>
        </>
      }
    >
      <p className="mb-3 text-sm text-slate-600">
        Set a temporary password for <strong>{user?.email}</strong>. All of their sessions will be signed out.
      </p>
      <Field label="Temporary password" htmlFor="rp-pw" error={error} hint={PASSWORD_HINT}>
        <PasswordInput id="rp-pw" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} error={error} />
      </Field>
    </Dialog>
  );
}

// ------------------------------------------------------------------ delete
function DeleteDialog({ user, onClose, onDone }) {
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  useEffect(() => setError(''), [user]);

  const submit = async () => {
    setSaving(true);
    try {
      await usersApi.remove(user._id);
      onDone(`User ${user.email} deleted.`);
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog
      open={Boolean(user)}
      title="Delete user"
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button variant="danger" loading={saving} onClick={submit}>Delete</Button>
        </>
      }
    >
      <Notice type="error">{error}</Notice>
      <p className="text-sm text-slate-600">
        Delete <strong>{user?.name}</strong> ({user?.email})? They will be signed out and cannot sign in again. Their past
        actions stay in the audit log.
      </p>
    </Dialog>
  );
}

// ------------------------------------------------------------------ page
export default function UsersPage() {
  const { user: me, can } = useAuth();
  const canManage = can(PERM.USERS_MANAGE);
  const [search, setSearch] = useState('');
  const [role, setRole] = useState('');
  const [active, setActive] = useState('');
  const [page, setPage] = useState(1);
  const [notice, setNotice] = useState('');
  const [dialog, setDialog] = useState({ type: null, user: null });
  const debounced = useDebounced(search);

  useEffect(() => setPage(1), [debounced, role, active]);

  const { data, meta, error, loading, reload } = useApi(
    (opts) => usersApi.list({ search: debounced || undefined, role: role || undefined, isActive: active || undefined, page, limit: 20 }, opts),
    [debounced, role, active, page],
  );

  const close = () => setDialog({ type: null, user: null });
  const done = (msg) => {
    close();
    setNotice(msg);
    reload();
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900 sm:text-2xl">Users</h1>
          <p className="text-sm text-slate-500">Accounts, roles and access</p>
        </div>
        {canManage && (
          <Button onClick={() => setDialog({ type: 'create', user: null })}>
            <UserPlus className="h-4 w-4" aria-hidden /> Add user
          </Button>
        )}
      </div>

      {notice && <Notice onClose={() => setNotice('')}>{notice}</Notice>}

      <div className="grid gap-2 sm:grid-cols-[1fr_auto_auto]">
        <label className="relative">
          <span className="sr-only">Search users</span>
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden />
          <TextInput type="search" placeholder="Search name or email" value={search} onChange={(e) => setSearch(e.target.value)} className="pl-9" />
        </label>
        <SelectInput aria-label="Filter by role" value={role} onChange={(e) => setRole(e.target.value)}>
          <option value="">All roles</option>
          {ROLE_OPTIONS.map((r) => (
            <option key={r.value} value={r.value}>{r.label}</option>
          ))}
        </SelectInput>
        <SelectInput aria-label="Filter by status" value={active} onChange={(e) => setActive(e.target.value)}>
          <option value="">Active and disabled</option>
          <option value="true">Active only</option>
          <option value="false">Disabled only</option>
        </SelectInput>
      </div>

      {loading && <LoadingState label="Loading users…" />}
      {error && <ErrorState error={error} onRetry={reload} />}
      {data?.length === 0 && <EmptyState title="No users found" description="Try a different search or filter." icon={Users} />}

      {data?.length > 0 && (
        <ul className="grid gap-3 lg:grid-cols-2">
          {data.map((u) => {
            const isSelf = String(u._id) === String(me._id);
            return (
              <li key={u._id} className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-200/70">
                <div className="flex items-start gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-navy-50 font-semibold text-navy-700">
                    {u.name.charAt(0).toUpperCase()}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold text-slate-900">
                      {u.name} {isSelf && <span className="text-xs font-normal text-slate-400">(you)</span>}
                    </p>
                    <p className="truncate text-sm text-slate-500">{u.email}</p>
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      <StatusBadge status="hardware" label={roleLabel(u.role)} />
                      <StatusBadge status={u.isActive ? 'online' : 'offline'} label={u.isActive ? 'Active' : 'Disabled'} />
                      {u.mustChangePassword && <StatusBadge status="demo" label="Password change pending" />}
                    </div>
                    <p className="mt-1.5 text-xs text-slate-400">Last sign-in: {timeAgo(u.lastLoginAt)}</p>
                  </div>
                </div>
                {canManage && (
                  <div className="mt-3 flex flex-wrap gap-1 border-t border-slate-100 pt-3">
                    <Button variant="ghost" className="px-3 py-1.5" onClick={() => setDialog({ type: 'edit', user: u })}>
                      <Pencil className="h-4 w-4" aria-hidden /> Edit
                    </Button>
                    {!isSelf && (
                      <>
                        <Button variant="ghost" className="px-3 py-1.5" onClick={() => setDialog({ type: 'reset', user: u })}>
                          <KeyRound className="h-4 w-4" aria-hidden /> Reset password
                        </Button>
                        <Button variant="ghost" className="px-3 py-1.5 text-red-600 hover:bg-red-50" onClick={() => setDialog({ type: 'delete', user: u })}>
                          <Trash2 className="h-4 w-4" aria-hidden /> Delete
                        </Button>
                      </>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {meta && meta.totalPages > 1 && (
        <nav className="flex items-center justify-center gap-3 text-sm" aria-label="Pagination">
          <Button variant="secondary" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>Previous</Button>
          <span className="text-slate-500">Page {meta.page} of {meta.totalPages}</span>
          <Button variant="secondary" disabled={page >= meta.totalPages} onClick={() => setPage((p) => p + 1)}>Next</Button>
        </nav>
      )}

      <UserFormDialog
        open={dialog.type === 'create' || dialog.type === 'edit'}
        mode={dialog.type === 'edit' ? 'edit' : 'create'}
        initial={dialog.type === 'edit' ? dialog.user : null}
        isSelf={dialog.user && String(dialog.user._id) === String(me._id)}
        onClose={close}
        onSaved={done}
      />
      <ResetPasswordDialog user={dialog.type === 'reset' ? dialog.user : null} onClose={close} onDone={done} />
      <DeleteDialog user={dialog.type === 'delete' ? dialog.user : null} onClose={close} onDone={done} />
    </div>
  );
}
```

### `frontend/src/pages/ForbiddenPage.jsx`

**Purpose:** NEW. 403 page.

```jsx
import { ShieldAlert } from 'lucide-react';
import { Link } from 'react-router-dom';
import { EmptyState } from '../components/ui/States.jsx';

export default function ForbiddenPage() {
  return (
    <EmptyState
      title="You don't have access to this page"
      description="Your role does not include this feature. Contact the system administrator if you think this is a mistake."
      icon={ShieldAlert}
    >
      <Link to="/" className="rounded-lg bg-navy-900 px-4 py-2 text-sm font-medium text-white hover:bg-navy-800">
        Go to home
      </Link>
    </EmptyState>
  );
}
```

### `frontend/src/App.jsx`

**Purpose:** UPDATED. Public and protected routes with per-page permissions.

```jsx
import { Navigate, Route, Routes } from 'react-router-dom';
import { PERM } from './auth/permissions.js';
import { useAuth } from './auth/useAuth.js';
import ProtectedRoute from './components/auth/ProtectedRoute.jsx';
import AppLayout from './components/layout/AppLayout.jsx';
import ComingSoonPage from './pages/ComingSoonPage.jsx';
import DashboardPage from './pages/DashboardPage.jsx';
import LoginPage from './pages/LoginPage.jsx';
import NotFoundPage from './pages/NotFoundPage.jsx';
import ProfilePage from './pages/ProfilePage.jsx';
import ScreenDetailsPage from './pages/ScreenDetailsPage.jsx';
import ScreensPage from './pages/ScreensPage.jsx';
import UsersPage from './pages/UsersPage.jsx';
import LedSimulatorPage from './pages/simulator/LedSimulatorPage.jsx';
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
      {/* Full-screen simulator receiver: runs on a TV/monitor without a user session */}
      <Route path="/simulator/:screenId" element={<LedSimulatorPage />} />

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
        <Route element={<ProtectedRoute permission={PERM.SIMULATOR_VIEW} />}>
          <Route path="simulator" element={<SimulatorIndexPage />} />
        </Route>
        <Route element={<ProtectedRoute permission={PERM.USERS_READ} />}>
          <Route path="users" element={<UsersPage />} />
        </Route>
        <Route
          path="announcements"
          element={<ComingSoonPage title="Announcements" phase={3} description="Create, edit, submit and view announcements." />}
        />
        <Route path="profile" element={<ProfilePage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  );
}
```

### `frontend/src/main.jsx`

**Purpose:** UPDATED. Wraps the app in AuthProvider.

```jsx
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App.jsx';
import { AuthProvider } from './auth/AuthProvider.jsx';
import './index.css';

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <BrowserRouter>
      <AuthProvider>
        <App />
      </AuthProvider>
    </BrowserRouter>
  </StrictMode>,
);
```

---

## Verification and docs

### `verify-phase2.ps1`

**Purpose:** NEW. PowerShell end-to-end check against the running backend.

```powershell
# Phase 2 end-to-end check: login, tokens, profile and role-based access against the RUNNING backend.
# Prerequisites: MongoDB running, `npm run seed`, `npm run seed:demo-users`, backend `npm run dev`.
# Run from the project root:
#   powershell -ExecutionPolicy Bypass -File .\verify-phase2.ps1
# Works in Windows PowerShell 5.1 and PowerShell 7.

param(
    [string]$Api = 'http://localhost:5000/api',
    [string]$AdminEmail = 'admin@college.local'
)

$failures = 0
function Pass($m) { Write-Host "  [PASS] $m" -ForegroundColor Green }
function Fail($m) { Write-Host "  [FAIL] $m" -ForegroundColor Red; $script:failures++ }
function Expect($label, $res, [int]$status, [string]$code = $null) {
    $actualCode = if ($res.Body -and $res.Body.error) { $res.Body.error.code } else { '' }
    if ($res.Status -eq $status -and (-not $code -or $actualCode -eq $code)) { Pass "$label -> $status $actualCode" }
    else { Fail "$label -> expected $status $code, got $($res.Status) $actualCode" }
}

function Call([string]$Method, [string]$Path, $Body = $null, [string]$Token = $null) {
    $headers = @{ 'X-Requested-With' = 'XMLHttpRequest' }
    if ($Token) { $headers['Authorization'] = "Bearer $Token" }
    $params = @{ Method = $Method; Uri = "$Api$Path"; Headers = $headers; UseBasicParsing = $true; ContentType = 'application/json' }
    if ($null -ne $Body) { $params['Body'] = ($Body | ConvertTo-Json -Compress) }
    try {
        $r = Invoke-WebRequest @params
        return @{ Status = [int]$r.StatusCode; Body = ($r.Content | ConvertFrom-Json) }
    } catch {
        $resp = $_.Exception.Response
        if (-not $resp) { return @{ Status = 0; Body = $null } }
        $content = $null
        try { if ($_.ErrorDetails.Message) { $content = $_.ErrorDetails.Message | ConvertFrom-Json } } catch {}
        return @{ Status = [int]$resp.StatusCode; Body = $content }
    }
}

function Read-Secret($prompt) {
    $s = Read-Host -Prompt $prompt -AsSecureString
    $b = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($s)
    try { [Runtime.InteropServices.Marshal]::PtrToStringBSTR($b) } finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($b) }
}

Write-Host "`n0. Backend reachable" -ForegroundColor Cyan
$h = Call GET '/health'
if ($h.Status -eq 200 -and $h.Body.data.database -eq 'connected') { Pass 'API up and database connected' }
else { Fail "Backend/DB not ready (status $($h.Status)). Start MongoDB and 'npm run dev'."; exit 1 }

$adminPw = Read-Secret "Super Admin password for $AdminEmail"
$demoPw = Read-Secret 'SEED_DEMO_PASSWORD (press Enter to skip role checks)'

Write-Host "`n1. Login" -ForegroundColor Cyan
$admin = Call POST '/auth/login' @{ email = $AdminEmail; password = $adminPw }
Expect 'Super Admin correct password' $admin 200
$adminToken = $admin.Body.data.accessToken
if ($admin.Body -and ($admin.Body | ConvertTo-Json -Depth 6) -match 'passwordHash') { Fail 'Login response contains passwordHash' } else { Pass 'No password hash in login response' }
Expect 'Wrong password' (Call POST '/auth/login' @{ email = $AdminEmail; password = 'Definitely-Wrong-1' }) 401 'INVALID_CREDENTIALS'
Expect 'Invalid email format' (Call POST '/auth/login' @{ email = 'not-an-email'; password = 'x' }) 400 'VALIDATION_ERROR'
Expect 'Unknown email' (Call POST '/auth/login' @{ email = 'nobody@college.local'; password = 'Whatever-123' }) 401 'INVALID_CREDENTIALS'

Write-Host "`n2. Tokens" -ForegroundColor Cyan
Expect 'No token on protected route' (Call GET '/screens') 401 'UNAUTHORIZED'
Expect 'Garbage token' (Call GET '/auth/profile' $null 'abc.def.ghi') 401 'INVALID_TOKEN'
Expect 'Valid token -> profile' (Call GET '/auth/profile' $null $adminToken) 200
$fakeExpired = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAiLCJleHAiOjF9.x'
Expect 'Tampered/expired-looking token' (Call GET '/auth/profile' $null $fakeExpired) 401

Write-Host "`n3. Super Admin access" -ForegroundColor Cyan
Expect 'List users' (Call GET '/users?limit=5' $null $adminToken) 200
Expect 'Screens' (Call GET '/screens' $null $adminToken) 200
Expect 'Dashboard' (Call GET '/dashboard/summary' $null $adminToken) 200
Expect 'Change own role (blocked)' (Call PUT "/users/$($admin.Body.data.user._id)" @{ role = 'viewer' } $adminToken) 403 'CANNOT_CHANGE_OWN_ROLE'

if ($demoPw) {
    Write-Host "`n4. Role-based access (demo users)" -ForegroundColor Cyan
    $tok = @{}
    foreach ($r in 'principal', 'staff', 'operator', 'viewer') {
        $res = Call POST '/auth/login' @{ email = "$r@college.local"; password = $demoPw }
        if ($res.Status -eq 200) { $tok[$r] = $res.Body.data.accessToken; Pass "$r login ($($res.Body.data.user.role))" }
        else { Fail "$r login failed ($($res.Status)). Run 'npm run seed:demo-users'." }
    }
    Expect 'Disabled user login' (Call POST '/auth/login' @{ email = 'disabled@college.local'; password = $demoPw }) 403 'ACCOUNT_DISABLED'
    Expect 'Staff -> list users' (Call GET '/users' $null $tok['staff']) 403 'FORBIDDEN'
    Expect 'Staff -> create user' (Call POST '/users' @{ name = 'X Y'; email = 'x@y.z'; role = 'super_admin'; password = 'Abcdefgh123' } $tok['staff']) 403 'FORBIDDEN'
    Expect 'Staff -> register' (Call POST '/auth/register' @{ name = 'X Y'; email = 'x@y.z'; role = 'staff'; password = 'Abcdefgh123' } $tok['staff']) 403 'FORBIDDEN'
    Expect 'Staff -> escalate via profile' (Call PUT '/auth/profile' @{ role = 'super_admin' } $tok['staff']) 400 'VALIDATION_ERROR'
    Expect 'Staff -> screens' (Call GET '/screens' $null $tok['staff']) 200
    Expect 'Principal -> screens' (Call GET '/screens' $null $tok['principal']) 200
    Expect 'Principal -> list users' (Call GET '/users' $null $tok['principal']) 403 'FORBIDDEN'
    Expect 'Operator -> screen list' (Call GET '/screens' $null $tok['operator']) 200
    Expect 'Viewer -> screens' (Call GET '/screens' $null $tok['viewer']) 403 'FORBIDDEN'
    Expect 'Viewer -> dashboard' (Call GET '/dashboard/summary' $null $tok['viewer']) 403 'FORBIDDEN'
    Expect 'Viewer -> profile' (Call GET '/auth/profile' $null $tok['viewer']) 200

    $p = (Call GET '/auth/profile' $null $tok['principal']).Body.data.permissions
    if ($p -contains 'announcements:approve' -and $p -notcontains 'announcements:publish') { Pass 'Principal: can approve, cannot publish' } else { Fail 'Principal permissions wrong' }
    $o = (Call GET '/auth/profile' $null $tok['operator']).Body.data.permissions
    if ($o -contains 'announcements:publish' -and $o -notcontains 'announcements:approve') { Pass 'Operator: can publish, cannot approve' } else { Fail 'Operator permissions wrong' }
} else {
    Write-Host "`n4. Role checks skipped (no demo password given)" -ForegroundColor Yellow
}

Write-Host "`n5. Logout" -ForegroundColor Cyan
Expect 'Logout' (Call POST '/auth/logout') 200

Write-Host ''
if ($failures -eq 0) { Write-Host 'ALL PHASE 2 CHECKS PASSED' -ForegroundColor Green; exit 0 }
Write-Host "$failures CHECK(S) FAILED" -ForegroundColor Red; exit 1
```

### `docs/API.md`

**Purpose:** NEW. API reference (Phases 1–2), error codes and the permission matrix.

````markdown
# API Reference (Phases 1–2)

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
| announcements:read_published | ✔ | ✔ | ✔ | ✔ | ✔ |
| announcements:read_own / create / edit_own_draft / submit | ✔ | | ✔ | | |
| announcements:read_approved | ✔ | ✔ | | ✔ | |
| announcements:read_all | ✔ | ✔ | | | |
| announcements:approve | ✔ | ✔ | | | |
| announcements:publish | ✔ | | | ✔ | |
| emergency:create, emergency:authorize | ✔ | ✔ | | | |

The announcement and emergency endpoints that use these permissions arrive in Phases 3–7. Phase 2 tests already check these permission rules through the real middleware.
````

### `docs/PHASE2.md`

**Purpose:** NEW. Changes, installation, database changes, session design, production cookie configuration, testing and expected results.

````markdown
# Phase 2: Authentication and Role-Based Access Control

Phase 2 adds sign-in, sessions, user management and permission checks on the server, on top of the Phase 1 code. All Phase 1 features still work. Screens and the dashboard now require you to sign in.

## 1. What changed

### Backend: new files
| File | Purpose |
|---|---|
| `src/config/permissions.js` | Role → permission matrix, `hasPermission()`, `permissionsFor()` |
| `src/models/RefreshToken.js` | Hashed, rotating refresh tokens with reuse detection and a TTL index |
| `src/services/tokenService.js` | Sign/verify JWT access tokens; issue/rotate/revoke refresh tokens; cookie options |
| `src/services/auditService.js` | Audit-log writer that never throws |
| `src/middleware/authMiddleware.js` | `authenticate`: verifies the JWT and reloads the user from the DB on every request |
| `src/middleware/roleMiddleware.js` | `authorize(...roles)` and `requirePermission(...perms)`; denied attempts are audited |
| `src/middleware/rateLimiters.js` | Login brute-force limiter and sensitive-action limiter |
| `src/middleware/validate.js` | Strict body validation with zod (unknown fields are rejected) |
| `src/validation/authSchemas.js` | Login, profile, password and user schemas |
| `src/controllers/authController.js` | Login, refresh, logout, logout-all, profile, password change |
| `src/controllers/userController.js` | List, get, create, update, reset password, delete users |
| `src/routes/authRoutes.js`, `src/routes/userRoutes.js` | Route wiring with auth and permissions |
| `src/utils/passwordPolicy.js` | Password rules |
| `src/utils/serializeUser.js` | Allow-list of user fields that may leave the server |
| `scripts/migrate-phase2.js` | Database migration |
| `scripts/seedDemoUsers.js` | One demo account per role, for local testing only |
| `tests/auth.test.js`, `tests/rbac.test.js`, `tests/permissions.test.js`, `tests/helpers/testUtils.js` | Tests |

### Backend: updated files
`config/constants.js` (role `faculty` → `staff`, role labels), `config/env.js` (auth and cookie settings), `models/User.js` (`mustChangePassword`, hashing guard), `models/index.js`, `routes/index.js` (protection), `app.js` (cookie-parser, CORS headers), `scripts/seed.js` (password policy), `.env.example`, `package.json`, `tests/api.integration.test.js` and `tests/health.test.js`.

### Frontend: new files
`src/auth/tokenStore.js`, `AuthContext.js`, `AuthProvider.jsx`, `useAuth.js`, `permissions.js`; `src/components/auth/ProtectedRoute.jsx`; `src/components/ui/Form.jsx`, `Dialog.jsx`; `src/pages/LoginPage.jsx`, `ProfilePage.jsx`, `UsersPage.jsx`, `ForbiddenPage.jsx`.

### Frontend: updated files
`src/api/client.js` (auth header, single-flight token refresh, cookies), `src/api/endpoints.js`, `src/App.jsx` (public and protected routes), `src/main.jsx` (`AuthProvider`), `src/components/layout/AppLayout.jsx` (role-based sidebar and bottom nav, user chip, sign out).

## 2. Installation (Windows PowerShell)

```powershell
cd $HOME\Projects\smart-campus-led\backend
npm install                        # adds cookie-parser and zod

# Add the new settings to your existing .env (compare with .env.example):
#   JWT_SECRET (required, 32+ random chars), JWT_EXPIRES_IN, JWT_ISSUER, JWT_AUDIENCE,
#   REFRESH_TOKEN_TTL_DAYS, REFRESH_REUSE_GRACE_SECONDS, COOKIE_SECURE=false, COOKIE_SAMESITE=lax,
#   LOGIN_RATE_LIMIT, MAX_FAILED_LOGINS, LOCKOUT_MINUTES, SEED_DEMO_PASSWORD
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"   # paste as JWT_SECRET
code .env

npm run migrate:phase2             # database changes (safe to re-run)
npm run seed                       # Super Admin (skipped if it already exists)
npm run seed:demo-users            # principal / staff / operator / viewer / disabled demo accounts
npm test
npm run dev

# second terminal
cd $HOME\Projects\smart-campus-led\frontend
npm install
npm run dev                        # http://localhost:5173 → redirects to /login
```

> **Tip:** `verify-phase2.ps1` makes a few deliberately failed logins, and failed logins count toward the per-IP limit (10 per 15 minutes by default). If you run it many times in a row, set `LOGIN_RATE_LIMIT=50` in your **development** `.env`.

## 3. Database changes

| Collection | Change |
|---|---|
| `users` | Role value `faculty` renamed to `staff`. New field `mustChangePassword` (default `false`). `tokenVersion`, `failedLoginAttempts` and `lockUntil` are now actively used. Unique email index (deleted users excluded). |
| `refreshtokens` (**new**) | `tokenHash` (SHA-256, unique), `user`, `family`, `expiresAt` (**TTL index**: MongoDB deletes expired tokens automatically), `revokedAt`, `revokedReason`, `replacedByHash`, `createdByIp`, `userAgent`, timestamps. |
| `auditlogs` | New actions: `auth.login`, `auth.logout`, `auth.logout_all`, `auth.password_change`, `user.create`, `user.update`, `user.role_change`, `user.password_reset`, `user.delete`, `user.profile_update`, `access.denied`. |

`npm run migrate:phase2` applies all of this to an existing Phase 1 database.

## 4. How sessions work

```
login ──► access token (JWT, 15 min, in browser MEMORY only)
      └─► refresh token (random 384-bit string, httpOnly cookie, 7 days; only its SHA-256 is stored)

API call ── Bearer access token ──► authenticate()
            • verifies signature (HS256 only), issuer, audience, expiry
            • reloads user from MongoDB: isActive, role, tokenVersion (the role in the token is never trusted)
            • requirePermission() checks the matrix

401 TOKEN_EXPIRED ──► client calls POST /auth/refresh (cookie + X-Requested-With)
                      • the old refresh token is revoked and a new one issued (rotation)
                      • an old token used again → whole session family revoked (theft detection)
```

Sessions are revoked immediately when a user changes their password, an admin changes their role, email or active status, an admin resets their password, or they choose "Sign out of all devices". In each case `tokenVersion` is incremented and all refresh tokens are revoked.

## 5. Production cookie configuration

| Deployment | Settings | Why |
|---|---|---|
| Frontend and API on **different sites** (e.g. `campus-led.vercel.app` and `campus-led-api.onrender.com`) | `COOKIE_SECURE=true`, `COOKIE_SAMESITE=none`, `CORS_ORIGINS=https://campus-led.vercel.app` | The cookie is sent on a cross-site request, which browsers allow only with `SameSite=None; Secure`. The CSRF risk this opens is closed by the CORS allow-list plus the required `X-Requested-With` header: a custom header forces a CORS preflight, which unknown origins fail. |
| **Same site** (e.g. `app.college.edu` and `api.college.edu`) | `COOKIE_SECURE=true`, `COOKIE_SAMESITE=lax` (or `strict`) | Stronger CSRF protection; no need for `none`. |
| Behind a reverse proxy (Render, Nginx) | Keep `app.set('trust proxy', 1)` (already set) | Rate limiting and audit logs see the real client IP; `secure` cookies work over TLS termination. |

Always in production:
- `httpOnly` (always on), so JavaScript and any XSS can never read the refresh token.
- `Path=/api/auth`, so the cookie isn't sent with ordinary API calls.
- `NODE_ENV=production` makes the server refuse to start if `COOKIE_SECURE` is false, `JWT_SECRET` is weak, or `SameSite=None` is used without `Secure`.
- Keep `JWT_SECRET` only in the hosting provider's environment variables. Rotating it signs everyone out, which is safe.
- Some mobile browsers (Safari ITP) limit third-party cookies even with `SameSite=None`. For the smoothest Android/iOS PWA experience, serve the API from a subdomain of the frontend's domain (for example `api.<your-domain>`) and use `SameSite=lax`.

## 6. Testing

```powershell
cd backend
npm test
```

| Test file | Covers |
|---|---|
| `auth.test.js` | Correct login; incorrect password; invalid email; unknown email; disabled user; account lockout; audit of logins; valid, missing, **expired**, forged, `alg:none` and wrong-audience tokens; role claim ignored; token rejected after disable; refresh rotation; CSRF header; multi-tab grace; refresh-token **reuse detection**; logout; logout-all; profile update and role-escalation attempt; password change (old token revoked, new password works); weak and wrong current password; forced password change |
| `rbac.test.js` | **Staff → admin endpoints** (403 + audited); role access to screens and dashboard; viewer restrictions; Super Admin user CRUD, duplicates, weak passwords, invalid roles, unknown fields; self-role-change, self-disable and self-delete blocked; role change revokes sessions; **disabled user login**; password reset; soft delete; **Principal approval permission** and **Operator publishing permission** checked through the real middleware |
| `permissions.test.js` | Permission matrix and password policy (pure unit tests) |
| `api.integration.test.js`, `health.test.js`, `models.test.js`, `scheduleOverlap.test.js` | All Phase 1 tests, updated for authentication |

### Expected result

```
# tests 125
# suites 23
# pass 125
# fail 0
```

Those totals are counted from the test files: 7 files, 23 `describe` blocks, 125 test cases including the generated role-by-action cases. The first run downloads an in-memory MongoDB (~100 MB). After that, the suite takes roughly 30–60 seconds. Most of that is bcrypt, which is deliberately slow.

### End-to-end against your running backend

```powershell
powershell -ExecutionPolicy Bypass -File .\verify-phase2.ps1
```

It asks for the Super Admin and demo passwords, then checks:
- login success and failures
- token handling
- Super Admin access
- every demo role's allowed and denied endpoints
- principal approve and operator publish permissions
- that a disabled user can't sign in

It ends with `ALL PHASE 2 CHECKS PASSED`.

### Manual UI checks (desktop and phone)

1. Open `http://localhost:5173`. You should be redirected to **Sign in**.
2. Wrong password: "Invalid email or password." Bad email: inline field error.
3. Sign in as **admin**. The sidebar shows Dashboard, Announcements, Screens, LED Simulator, Users and Profile.
4. **Users → Add user**: create a Staff user with a temporary password. The card shows "Password change pending".
5. Sign out and sign in as that new user. You are taken straight to **Profile**, which asks you to change the password. After changing it, the app opens normally.
6. Sign in as `viewer@college.local`: you only see Announcements and Profile. Opening `/screens` directly shows "You don't have access".
7. Sign in as `staff@college.local` and open `/users`: you get the 403 page. The API also refuses (check DevTools → Network: 403).
8. As admin, disable `staff@college.local` while that user is signed in elsewhere. Their next action signs them out with "Your account has been disabled".
9. Reload the page while signed in: you stay signed in, because the session is restored from the refresh cookie.
10. On a phone (`npm run dev -- --host`, open `http://<PC-IP>:5173`): sign in, use the bottom nav, sign out from the top bar.

## 7. Phase 2 checklist

- [ ] `npm install` (backend and frontend) succeeds
- [ ] `npm run migrate:phase2`, `npm run seed`, `npm run seed:demo-users` succeed
- [ ] `npm test` → all tests pass
- [ ] `verify-phase2.ps1` → `ALL PHASE 2 CHECKS PASSED`
- [ ] Manual UI checks 1–10 behave as described
- [ ] Phase 1 still works when signed in: dashboard, screens and simulator

**Next: Phase 3, Announcement CRUD.** Phase 3 will only start after you confirm Phase 2 passes.
````
