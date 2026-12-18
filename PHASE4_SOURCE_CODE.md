# Smart Campus LED Platform — Phase 4 Source Code

Every file that is **new or changed** in Phase 4, with its exact path, its purpose and its complete source. Files not listed are unchanged from Phases 1–3.

---

## Backend — permissions, models, middleware

### `backend/package.json`

**Purpose:** UPDATED. Version 0.4.0; socket.io-client dev dependency (tests and the realtime check); migrate:phase4 script.

```json
{
  "name": "smart-campus-led-backend",
  "version": "0.4.0",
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
    "migrate:phase4": "node scripts/migrate-phase4.js"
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

### `backend/src/config/constants.js`

**Purpose:** UPDATED. Notification type announcement_ready_to_publish.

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

// Phase 3 supports text content only; image/video arrive with media management (Phase 7).
export const TEXT_CONTENT_TYPES = Object.freeze(['scrolling_text', 'static_text']);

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

### `backend/src/config/permissions.js`

**Purpose:** UPDATED. hasUserPermission / effectivePermissionsFor: a Super Admin needs explicit authorisation for approval powers.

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

### `backend/src/models/User.js`

**Purpose:** UPDATED. canApproveAnnouncements flag.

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

### `backend/src/models/Announcement.js`

**Purpose:** UPDATED. approvalComment; rule: approved/scheduled/published requires a recorded approval.

```javascript
import crypto from 'node:crypto';
import mongoose from 'mongoose';
import {
  ANIMATIONS,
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

### `backend/src/models/ApprovalLog.js`

**Purpose:** UPDATED. submittedBy, reviewedBy alias, title snapshot, comment, reason required for rejections, indexes; append-only.

```javascript
import mongoose from 'mongoose';
import { ANNOUNCEMENT_STATUS_VALUES, APPROVAL_ACTIONS, ROLE_VALUES } from '../config/constants.js';
import { makeAppendOnly } from './plugins/appendOnly.js';

const { Schema } = mongoose;

/**
 * Immutable record of every workflow decision on an announcement.
 *   announcement  — Announcement ID
 *   submittedBy   — author of the announcement
 *   reviewedBy    — who performed the action (stored as `actor`; for submissions, the submitter)
 *   action        — submitted | resubmitted | approved | rejected | emergency_authorized | withdrawn
 *   fromStatus / toStatus — previous and new status
 *   reason        — rejection reason (required for "rejected")
 *   comment       — optional note from the reviewer on approval
 *   createdAt     — timestamp
 * Append-only: updates and deletes are blocked by the appendOnly plugin, and there is no API
 * that modifies or deletes these records.
 */
const approvalLogSchema = new Schema(
  {
    announcement: { type: Schema.Types.ObjectId, ref: 'Announcement', required: true },
    announcementTitle: { type: String, trim: true, maxlength: 150, default: '' }, // snapshot at decision time
    submittedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    action: { type: String, enum: APPROVAL_ACTIONS, required: true },
    actor: { type: Schema.Types.ObjectId, ref: 'User', required: true, alias: 'reviewedBy' },
    actorRole: { type: String, enum: ROLE_VALUES, required: true },
    fromStatus: { type: String, enum: ANNOUNCEMENT_STATUS_VALUES, required: true },
    toStatus: { type: String, enum: ANNOUNCEMENT_STATUS_VALUES, required: true },
    reason: { type: String, trim: true, maxlength: 500, default: '' },
    comment: { type: String, trim: true, maxlength: 500, default: '' },
    revision: { type: Number, default: 1 },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

approvalLogSchema.index({ announcement: 1, createdAt: -1 });
approvalLogSchema.index({ actor: 1, createdAt: -1 });
approvalLogSchema.index({ action: 1, createdAt: -1 });
approvalLogSchema.index({ submittedBy: 1, createdAt: -1 });

approvalLogSchema.pre('validate', function requireReason() {
  if (this.action === 'rejected' && !this.reason) {
    this.invalidate('reason', 'A rejection reason is required');
  }
});

makeAppendOnly(approvalLogSchema);

export const ApprovalLog = mongoose.models.ApprovalLog || mongoose.model('ApprovalLog', approvalLogSchema);
```

### `backend/src/middleware/roleMiddleware.js`

**Purpose:** UPDATED. Per-user permission checks.

```javascript
import { hasUserPermission } from '../config/permissions.js';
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

/** Require AT LEAST ONE of the listed permissions. */
export function requireAnyPermission(...permissions) {
  return (req, _res, next) => {
    if (!req.user) return next(ApiError.unauthorized());
    if (!permissions.some((p) => hasUserPermission(req.user, p))) return next(deny(req, permissions));
    return next();
  };
}

/**
 * Require ALL listed permissions (see config/permissions.js).
 * Uses the user-aware check, so a Super Admin needs explicit authorisation for approval powers.
 */
export function requirePermission(...permissions) {
  return (req, _res, next) => {
    if (!req.user) return next(ApiError.unauthorized());
    if (!permissions.every((p) => hasUserPermission(req.user, p))) return next(deny(req, permissions));
    return next();
  };
}
```

### `backend/src/middleware/authMiddleware.js`

**Purpose:** UPDATED. Loads the approval flag onto req.user.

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
  };

  const path = req.originalUrl.split('?')[0].replace(/\/$/, '');
  if (user.mustChangePassword && !PASSWORD_CHANGE_ALLOWED.has(path)) {
    throw new ApiError(403, 'PASSWORD_CHANGE_REQUIRED', 'You must change your password before continuing');
  }

  return next();
}
```

### `backend/src/utils/serializeUser.js`

**Purpose:** UPDATED. Effective permissions and the approval flag.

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
    createdAt: u.createdAt,
    updatedAt: u.updatedAt,
  };
  if (includePermissions) out.permissions = effectivePermissionsFor(u);
  return out;
}
```

### `backend/src/validation/authSchemas.js`

**Purpose:** UPDATED. canApproveAnnouncements on user update.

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
    // Phase 4: approval authorisation for Super Admin accounts
    canApproveAnnouncements: z.boolean().optional(),
  })
  .strict()
  .refine((v) => Object.keys(v).length > 0, { message: 'Nothing to update' });

export const resetPasswordSchema = z.object({ newPassword: passwordInput }).strict();
```

### `backend/src/controllers/userController.js`

**Purpose:** UPDATED. Grant/revoke approval authorisation (Super Admin targets only, never yourself, audited).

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

  if (changes.canApproveAnnouncements !== undefined) {
    if (isSelf) {
      throw new ApiError(403, 'CANNOT_CHANGE_OWN_APPROVAL', 'Another Super Admin must grant or remove your approval authorisation');
    }
    const finalRole = changes.role ?? target.role;
    if (changes.canApproveAnnouncements && finalRole !== ROLES.SUPER_ADMIN) {
      throw ApiError.badRequest('Approval authorisation applies to Super Admin accounts only (the Principal can always approve)', [
        { field: 'canApproveAnnouncements', message: 'Only for Super Admin accounts' },
      ]);
    }
  }

  const roleChanged = changes.role !== undefined && changes.role !== target.role;
  const disabling = changes.isActive === false && target.isActive;
  const emailChanged = changes.email !== undefined && changes.email !== target.email;

  if ((roleChanged && target.role === ROLES.SUPER_ADMIN) || disabling) await assertNotLastSuperAdmin(target);
  if (emailChanged && (await User.exists({ email: changes.email, _id: { $ne: target._id } }))) {
    throw ApiError.conflict('A user with this email already exists', [{ field: 'email', message: 'Email already in use' }]);
  }
  await assertRefsExist(changes);

  const before = { role: target.role, isActive: target.isActive, email: target.email, canApproveAnnouncements: target.canApproveAnnouncements };
  for (const key of ['name', 'email', 'role', 'phone', 'department', 'campus', 'isActive', 'canApproveAnnouncements']) {
    if (changes[key] !== undefined) target[key] = changes[key];
  }
  // Leaving the Super Admin role removes approval authorisation.
  if (target.role !== ROLES.SUPER_ADMIN) target.canApproveAnnouncements = false;
  const approvalChanged = changes.canApproveAnnouncements !== undefined && changes.canApproveAnnouncements !== before.canApproveAnnouncements;

  // Security-relevant changes end the user's existing sessions immediately.
  const revoke = roleChanged || disabling || emailChanged;
  if (revoke) target.tokenVersion = (target.tokenVersion || 0) + 1;
  await target.save();
  if (revoke) await revokeAllUserTokens(target._id, disabling ? 'user_disabled' : 'admin_action');

  await target.populate(POPULATE);
  await recordAudit(req, {
    action: roleChanged ? 'user.role_change' : approvalChanged ? 'user.approval_authorisation' : 'user.update',
    entityType: 'User',
    entityId: target._id,
    message: roleChanged ? `Role ${before.role} → ${target.role}` : `Updated ${target.email}`,
    metadata: {
      before,
      after: { role: target.role, isActive: target.isActive, email: target.email, canApproveAnnouncements: target.canApproveAnnouncements },
      fields: Object.keys(changes),
    },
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

---

## Backend — approval workflow

### `backend/src/services/announcementPolicy.js`

**Purpose:** UPDATED. approvalDenial, publishDenial, canUserApprove; the actions list gains canReject.

```javascript
/**
 * Pure announcement access rules — no database, no I/O.
 * Kept separate from announcementService.js so every permission decision can be unit-tested
 * in isolation (see tests/announcementPolicy.test.js).
 */
import { ANNOUNCEMENT_STATUS as S, APPROVED_OR_LATER, EDITABLE_STATUSES, ROLES } from '../config/constants.js';
import { PERMISSIONS as P, hasPermission, hasUserPermission } from '../config/permissions.js';
import { ApiError } from '../utils/ApiError.js';

export const MAX_WINDOW_DAYS = 366;

const idOf = (v) => String(v?._id ?? v);

/** MongoDB filter of announcements the user may see. */
export function visibilityFilter(user) {
  const { role } = user;
  if (hasPermission(role, P.ANN_READ_ALL)) return {};
  const or = [];
  if (hasPermission(role, P.ANN_READ_OWN) || hasPermission(role, P.EMERGENCY_CREATE)) or.push({ createdBy: user.id });
  if (hasPermission(role, P.ANN_READ_APPROVED)) or.push({ status: { $in: APPROVED_OR_LATER } });
  if (hasPermission(role, P.ANN_READ_PUBLISHED)) or.push({ status: S.PUBLISHED });
  return or.length ? { $or: or } : { _id: null };
}

/** Same rule as visibilityFilter, evaluated on one document. */
export function canView(user, ann) {
  const { role } = user;
  if (hasPermission(role, P.ANN_READ_ALL)) return true;
  if ((hasPermission(role, P.ANN_READ_OWN) || hasPermission(role, P.EMERGENCY_CREATE)) && idOf(ann.createdBy) === idOf(user.id)) return true;
  if (hasPermission(role, P.ANN_READ_APPROVED) && APPROVED_OR_LATER.includes(ann.status)) return true;
  return hasPermission(role, P.ANN_READ_PUBLISHED) && ann.status === S.PUBLISHED;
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
  return problems;
}
```

### `backend/src/services/announcementService.js`

**Purpose:** UPDATED. Submission notifies approvers live; logs author and title; correct resubmitted detection.

```javascript
import { ANNOUNCEMENT_STATUS as S, EXPIRABLE_STATUSES } from '../config/constants.js';
import { env } from '../config/env.js';
import { PERMISSIONS as P, hasPermission } from '../config/permissions.js';
import { Announcement, ApprovalLog, AuditLog, Screen } from '../models/index.js';
import { computeContentHash } from '../models/Announcement.js';
import { ApiError } from '../utils/ApiError.js';
import { parseDateInput } from '../utils/datetime.js';
import { escapeRegex } from '../utils/sanitize.js';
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
  { path: 'targetScreens', select: 'name code building location dimensions integrationMode isDemo isActive' },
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
  const data = {
    title: body.title,
    description: body.description || '',
    category: body.category,
    priority: body.category === 'emergency' ? 'emergency' : body.priority || 'normal',
    contentType,
    content: { text: body.content.text },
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
  for (const key of ['title', 'description', 'priority', 'contentType']) {
    if (body[key] !== undefined) ann[key] = body[key];
  }
  if (body.content) ann.content.text = body.content.text;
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

### `backend/src/services/approvalService.js`

**Purpose:** NEW. Pending queue, dashboard summary, review detail, history, approve, reject (protected against double approval; logs, audit, notifications, live events).

```javascript
import { ANNOUNCEMENT_STATUS as S } from '../config/constants.js';
import { Announcement, ApprovalLog } from '../models/index.js';
import { emitToRole, emitToUsers } from '../socket/index.js';
import { ApiError } from '../utils/ApiError.js';
import { env } from '../config/env.js';
import { parseDateInput } from '../utils/datetime.js';
import { escapeRegex } from '../utils/sanitize.js';
import { approvalDenial } from './announcementPolicy.js';
import { expireDueAnnouncements, loadDetailed, toDTO } from './announcementService.js';
import { recordAudit } from './auditService.js';
import { approverIds, notifyUsers, operatorIds } from './notificationService.js';

const PEOPLE = 'name email role';
const LIST_POPULATE = [
  { path: 'createdBy', select: PEOPLE },
  { path: 'targetScreens', select: 'name code dimensions building location' },
];

function logDTO(l) {
  const author = l.submittedBy || l.announcement?.createdBy || null;
  return {
    _id: l._id,
    announcementId: l.announcement?._id ?? l.announcement,
    announcementTitle: l.announcementTitle || l.announcement?.title || '(untitled)',
    currentStatus: l.announcement?.status ?? null,
    action: l.action,
    fromStatus: l.fromStatus,
    toStatus: l.toStatus,
    reason: l.reason || '',
    comment: l.comment || '',
    submittedBy: author && author.name ? { _id: author._id, name: author.name, role: author.role } : null,
    reviewedBy: l.actor ? { _id: l.actor._id, name: l.actor.name, role: l.actor.role } : null,
    at: l.createdAt,
  };
}

const LOG_POPULATE = [
  { path: 'actor', select: PEOPLE },
  { path: 'submittedBy', select: PEOPLE },
  { path: 'announcement', select: 'title status createdBy', populate: { path: 'createdBy', select: PEOPLE }, options: { withDeleted: true } },
];

// ---------------------------------------------------------------- queries

export async function pendingQueue(user, q) {
  await expireDueAnnouncements();
  const and = [{ status: S.PENDING }];
  if (q.category) and.push({ category: q.category });
  if (q.priority) and.push({ priority: q.priority });
  if (q.emergency === 'true') and.push({ isEmergency: true });
  if (q.emergency === 'false') and.push({ isEmergency: false });
  if (q.search) {
    const rx = new RegExp(escapeRegex(q.search), 'i');
    and.push({ $or: [{ title: rx }, { 'content.text': rx }, { description: rx }] });
  }
  const filter = { $and: and };
  const skip = (q.page - 1) * q.limit;

  let items;
  if (q.sort === 'priority') {
    // Emergency first, then high → normal → low, then oldest submission (fair queue).
    const rank = { $switch: { branches: [
      { case: { $eq: ['$priority', 'emergency'] }, then: 0 },
      { case: { $eq: ['$priority', 'high'] }, then: 1 },
      { case: { $eq: ['$priority', 'normal'] }, then: 2 },
    ], default: 3 } };
    const ids = await Announcement.aggregate([
      { $match: { ...filter, isDeleted: { $ne: true } } },
      { $addFields: { _rank: rank } },
      { $sort: { _rank: 1, submittedAt: 1, _id: 1 } },
      { $skip: skip },
      { $limit: q.limit },
      { $project: { _id: 1 } },
    ]);
    const docs = await Announcement.find({ _id: { $in: ids.map((d) => d._id) } }).populate(LIST_POPULATE);
    const order = new Map(ids.map((d, i) => [String(d._id), i]));
    items = docs.sort((a, b) => order.get(String(a._id)) - order.get(String(b._id)));
  } else {
    const sort = {
      oldest: { submittedAt: 1, _id: 1 },
      newest: { submittedAt: -1, _id: -1 },
      start_asc: { startAt: 1, submittedAt: 1 },
    }[q.sort];
    items = await Announcement.find(filter).populate(LIST_POPULATE).sort(sort).skip(skip).limit(q.limit);
  }
  const total = await Announcement.countDocuments(filter);
  return {
    items: items.map((a) => toDTO(a, user)),
    meta: { page: q.page, limit: q.limit, total, totalPages: Math.max(1, Math.ceil(total / q.limit)) },
  };
}

/** Numbers and short lists for the Principal dashboard. */
export async function approvalSummary(user) {
  await expireDueAnnouncements();
  const startOfToday = parseDateInput(`${new Date().toLocaleDateString('en-CA', { timeZone: env.collegeTimezone })}T00:00`, env.collegeTimezone);

  const [counts, recent, highPriority, emergencies, myRecent, decidedToday] = await Promise.all([
    Announcement.aggregate([
      { $match: { isDeleted: { $ne: true }, status: { $in: [S.PENDING, S.APPROVED, S.REJECTED, S.SCHEDULED, S.PUBLISHED] } } },
      { $group: { _id: '$status', n: { $sum: 1 } } },
    ]),
    Announcement.find({ status: S.PENDING }).populate(LIST_POPULATE).sort({ submittedAt: -1 }).limit(5),
    Announcement.find({ status: S.PENDING, priority: 'high' }).populate(LIST_POPULATE).sort({ submittedAt: 1 }).limit(5),
    Announcement.find({ status: S.PENDING, isEmergency: true }).populate(LIST_POPULATE).sort({ submittedAt: 1 }).limit(5),
    ApprovalLog.find({ actor: user.id, action: { $in: ['approved', 'rejected', 'emergency_authorized'] } })
      .sort({ createdAt: -1 })
      .limit(5)
      .populate(LOG_POPULATE)
      .lean(),
    ApprovalLog.aggregate([
      { $match: { createdAt: { $gte: startOfToday }, action: { $in: ['approved', 'rejected', 'emergency_authorized'] } } },
      { $group: { _id: '$action', n: { $sum: 1 } } },
    ]),
  ]);

  const c = Object.fromEntries(counts.map((r) => [r._id, r.n]));
  const t = Object.fromEntries(decidedToday.map((r) => [r._id, r.n]));
  const [highCount, emergencyCount] = await Promise.all([
    Announcement.countDocuments({ status: S.PENDING, priority: 'high' }),
    Announcement.countDocuments({ status: S.PENDING, isEmergency: true }),
  ]);
  return {
    counts: {
      pending: c[S.PENDING] || 0,
      approved: c[S.APPROVED] || 0,
      approvedTotal: (c[S.APPROVED] || 0) + (c[S.SCHEDULED] || 0) + (c[S.PUBLISHED] || 0),
      rejected: c[S.REJECTED] || 0,
      highPriorityPending: highCount,
      emergencyPending: emergencyCount,
    },
    today: { approved: (t.approved || 0) + (t.emergency_authorized || 0), rejected: t.rejected || 0 },
    recentlySubmitted: recent.map((a) => toDTO(a, user)),
    highPriority: highPriority.map((a) => toDTO(a, user)),
    emergencies: emergencies.map((a) => toDTO(a, user)),
    myRecentDecisions: myRecent.map(logDTO),
    canApprove: true,
  };
}

/** Everything a reviewer needs on one page. */
export async function reviewDetail(user, id) {
  await expireDueAnnouncements();
  const ann = await loadDetailed(id);
  if (!ann) throw ApiError.notFound('Announcement not found');
  const logs = await ApprovalLog.find({ announcement: id }).sort({ createdAt: -1 }).populate(LOG_POPULATE).lean();
  const denial = ann.status === S.PENDING ? approvalDenial(user, ann) : null;
  return {
    announcement: toDTO(ann, user),
    approvalHistory: logs.map(logDTO),
    reviewBlockedReason: denial ? { code: denial.code, message: denial.message } : null,
  };
}

export async function approvalHistory(user, q) {
  const filter = {};
  if (q.action?.length) filter.action = { $in: q.action };
  if (q.mine === 'true') filter.actor = user.id;
  if (q.search) filter.announcementTitle = new RegExp(escapeRegex(q.search), 'i');
  if (q.from || q.to) {
    filter.createdAt = {};
    if (q.from) filter.createdAt.$gte = parseDateInput(`${q.from}T00:00`, env.collegeTimezone);
    if (q.to) filter.createdAt.$lt = new Date(parseDateInput(`${q.to}T00:00`, env.collegeTimezone).getTime() + 86400000);
  }
  const [items, total] = await Promise.all([
    ApprovalLog.find(filter).sort({ createdAt: -1, _id: -1 }).skip((q.page - 1) * q.limit).limit(q.limit).populate(LOG_POPULATE).lean(),
    ApprovalLog.countDocuments(filter),
  ]);
  return {
    items: items.map(logDTO),
    meta: { page: q.page, limit: q.limit, total, totalPages: Math.max(1, Math.ceil(total / q.limit)) },
  };
}

// ---------------------------------------------------------------- decisions

async function loadReviewable(user, id) {
  await expireDueAnnouncements();
  const ann = await Announcement.findById(id);
  const denial = approvalDenial(user, ann);
  if (denial) throw denial;
  return ann;
}

/**
 * Change PENDING → newStatus only if nobody else reviewed or changed it meanwhile
 * (conditional update on status + revision prevents double approval).
 */
async function transition(ann, set) {
  const guard = { _id: ann._id, status: S.PENDING, ...(ann.revision != null ? { revision: ann.revision } : {}) };
  const res = await Announcement.updateOne(guard, { $set: set });
  if (!res.modifiedCount) {
    throw new ApiError(409, 'ALREADY_REVIEWED', 'This announcement was changed or reviewed by someone else. Refresh and try again.');
  }
}

export async function approve(user, id, { comment = '' }, req) {
  const ann = await loadReviewable(user, id);
  const now = new Date();
  const set = {
    status: S.APPROVED,
    approvedBy: user.id,
    approvedAt: now,
    approvalComment: comment,
    rejectedBy: null,
    rejectedAt: null,
    rejectionReason: '',
  };
  if (ann.isEmergency) Object.assign(set, { emergencyAuthorizedBy: user.id, emergencyAuthorizedAt: now });
  await transition(ann, set);

  const action = ann.isEmergency ? 'emergency_authorized' : 'approved';
  const log = await ApprovalLog.create({
    announcement: ann._id,
    announcementTitle: ann.title,
    submittedBy: ann.createdBy,
    action,
    actor: user.id,
    actorRole: user.role,
    fromStatus: S.PENDING,
    toStatus: S.APPROVED,
    comment,
    revision: ann.revision,
  });
  await recordAudit(req, {
    action: ann.isEmergency ? 'announcement.emergency_authorize' : 'announcement.approve',
    entityType: 'Announcement',
    entityId: ann._id,
    message: `${ann.isEmergency ? 'Authorised emergency alert' : 'Approved'} "${ann.title}"`,
    metadata: { fromStatus: S.PENDING, toStatus: S.APPROVED, comment },
  });

  // Notifications: author (unless self-authorised emergency) and LED operators.
  const author = String(ann.createdBy);
  if (author !== String(user.id)) {
    await notifyUsers([author], {
      type: 'announcement_approved',
      title: 'Announcement approved',
      message: `"${ann.title}" was approved by ${user.name}${comment ? `: ${comment}` : ''}`,
      link: `/announcements/${ann._id}`,
      entityType: 'Announcement',
      entityId: ann._id,
    });
  }
  const operators = await operatorIds();
  await notifyUsers(operators, {
    type: 'announcement_ready_to_publish',
    title: ann.isEmergency ? 'Emergency alert ready to publish' : 'Approved announcement ready to publish',
    message: `"${ann.title}" is approved and can be published`,
    link: `/announcements/${ann._id}`,
    entityType: 'Announcement',
    entityId: ann._id,
  });
  const payload = { id: String(ann._id), title: ann.title, status: S.APPROVED, isEmergency: ann.isEmergency };
  emitToUsers([author, ...(await approverIds())], 'announcement:approved', payload);
  emitToRole('led_operator', 'announcement:approved', payload);

  return { announcement: toDTO(await loadDetailed(ann._id), user), log: { _id: log._id, action, at: log.createdAt } };
}

export async function reject(user, id, { reason }, req) {
  const ann = await loadReviewable(user, id);
  await transition(ann, {
    status: S.REJECTED,
    rejectedBy: user.id,
    rejectedAt: new Date(),
    rejectionReason: reason,
    approvedBy: null,
    approvedAt: null,
  });

  const log = await ApprovalLog.create({
    announcement: ann._id,
    announcementTitle: ann.title,
    submittedBy: ann.createdBy,
    action: 'rejected',
    actor: user.id,
    actorRole: user.role,
    fromStatus: S.PENDING,
    toStatus: S.REJECTED,
    reason,
    revision: ann.revision,
  });
  await recordAudit(req, {
    action: 'announcement.reject',
    entityType: 'Announcement',
    entityId: ann._id,
    message: `Rejected "${ann.title}": ${reason}`,
    metadata: { fromStatus: S.PENDING, toStatus: S.REJECTED, reason },
  });

  const author = String(ann.createdBy);
  await notifyUsers([author], {
    type: 'announcement_rejected',
    title: 'Announcement needs changes',
    message: `"${ann.title}" was rejected by ${user.name}: ${reason}`,
    link: `/announcements/${ann._id}`,
    entityType: 'Announcement',
    entityId: ann._id,
  });
  emitToUsers([author, ...(await approverIds())], 'announcement:rejected', {
    id: String(ann._id),
    title: ann.title,
    status: S.REJECTED,
    reason,
  });

  return { announcement: toDTO(await loadDetailed(ann._id), user), log: { _id: log._id, action: 'rejected', at: log.createdAt } };
}
```

### `backend/src/controllers/approvalController.js`

**Purpose:** NEW. HTTP handlers.

```javascript
import * as approvals from '../services/approvalService.js';
import { ok } from '../utils/apiResponse.js';
import { assertObjectId } from '../utils/validators.js';

// GET /api/approvals/summary
export async function getSummary(req, res) {
  return ok(res, await approvals.approvalSummary(req.user));
}

// GET /api/approvals/pending
export async function getPending(req, res) {
  const { items, meta } = await approvals.pendingQueue(req.user, req.validatedQuery);
  return ok(res, items, meta);
}

// GET /api/approvals/history
export async function getHistory(req, res) {
  const { items, meta } = await approvals.approvalHistory(req.user, req.validatedQuery);
  return ok(res, items, meta);
}

// GET /api/approvals/:id
export async function getReview(req, res) {
  assertObjectId(req.params.id);
  return ok(res, await approvals.reviewDetail(req.user, req.params.id));
}

// POST /api/approvals/:id/approve
export async function approve(req, res) {
  assertObjectId(req.params.id);
  return ok(res, await approvals.approve(req.user, req.params.id, req.body, req));
}

// POST /api/approvals/:id/reject
export async function reject(req, res) {
  assertObjectId(req.params.id);
  return ok(res, await approvals.reject(req.user, req.params.id, req.body, req));
}
```

### `backend/src/routes/approvalRoutes.js`

**Purpose:** NEW. /api/approvals routes (approvers only; no PUT/DELETE).

```javascript
import { Router } from 'express';
import { PERMISSIONS as P } from '../config/permissions.js';
import { approve, getHistory, getPending, getReview, getSummary, reject } from '../controllers/approvalController.js';
import { authenticate } from '../middleware/authMiddleware.js';
import { requireDb } from '../middleware/requireDb.js';
import { requirePermission } from '../middleware/roleMiddleware.js';
import { validateBody, validateQuery } from '../middleware/validationMiddleware.js';
import { approveSchema, historyQuery, pendingQuery, rejectSchema } from '../validation/approvalSchemas.js';

/**
 * Approval workflow. Every route requires `announcements:approve`, checked per USER:
 * the Principal always has it; a Super Admin only when explicitly authorised.
 * Staff, LED Operators, Viewers and unauthorised Super Admins get 403 on all of them.
 * Further rules (self-approval, status, expiry, emergency) are enforced in approvalService.
 * There are deliberately no PUT/DELETE routes: approval history cannot be modified.
 */
const router = Router();
router.use(requireDb, authenticate, requirePermission(P.ANN_APPROVE));

router.get('/summary', getSummary);
router.get('/pending', validateQuery(pendingQuery), getPending);
router.get('/history', validateQuery(historyQuery), getHistory);
router.get('/:id', getReview);
router.post('/:id/approve', validateBody(approveSchema), approve);
router.post('/:id/reject', validateBody(rejectSchema), reject);

export default router;
```

### `backend/src/validation/approvalSchemas.js`

**Purpose:** NEW. Approve, reject, queue, history and notification query schemas.

```javascript
import { z } from 'zod';
import { ANNOUNCEMENT_CATEGORIES, APPROVAL_ACTIONS, PRIORITIES } from '../config/constants.js';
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
  })
  .strict();
```

### `backend/src/routes/index.js`

**Purpose:** UPDATED. Mounts /api/approvals and /api/notifications.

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
import announcementRoutes from './announcementRoutes.js';
import approvalRoutes from './approvalRoutes.js';
import authRoutes from './authRoutes.js';
import notificationRoutes from './notificationRoutes.js';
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
router.use('/announcements', announcementRoutes);
router.use('/approvals', approvalRoutes);
router.use('/notifications', notificationRoutes);

router.get('/dashboard/summary', requireDb, authenticate, requirePermission(PERMISSIONS.DASHBOARD_READ), getDashboardSummary);

const screensRead = [requireDb, authenticate, requirePermission(PERMISSIONS.SCREENS_READ)];
router.get('/screens', ...screensRead, listScreens);
router.get('/screens/:id', ...screensRead, getScreen);
router.get('/screens/:id/status', ...screensRead, getScreenStatus);

router.get('/simulator/screens/:id/content', requireDb, getSimulatorContent);

export default router;
```

---

## Backend — notifications and realtime

### `backend/src/services/notificationService.js`

**Purpose:** NEW. Store and push notifications; approver and operator recipients; notification center queries.

```javascript
import { ROLES } from '../config/constants.js';
import { Notification, User } from '../models/index.js';
import { emitToUser } from '../socket/index.js';
import { ApiError } from '../utils/ApiError.js';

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
  };
}

/** Store a notification for each recipient and push it live over Socket.IO. */
export async function notifyUsers(recipientIds, { type, title, message = '', link = '', entityType = null, entityId = null }) {
  const ids = [...new Set((recipientIds || []).filter(Boolean).map(String))];
  if (!ids.length) return [];
  const docs = await Notification.insertMany(
    ids.map((recipient) => ({ recipient, type, title, message, link, entityType, entityId })),
  );
  for (const d of docs) emitToUser(d.recipient, 'notification:new', toNotificationDTO(d));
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

export async function listNotifications(user, { page, limit, unread }) {
  const filter = { recipient: user.id, ...(unread === 'true' ? { isRead: false } : {}) };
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

### `backend/src/routes/notificationRoutes.js`

**Purpose:** NEW. /api/notifications (own only).

```javascript
import { Router } from 'express';
import { authenticate } from '../middleware/authMiddleware.js';
import { requireDb } from '../middleware/requireDb.js';
import { validateQuery } from '../middleware/validationMiddleware.js';
import { listNotifications, markAllRead, markRead, unreadCount } from '../services/notificationService.js';
import { ok } from '../utils/apiResponse.js';
import { assertObjectId } from '../utils/validators.js';
import { notificationsQuery } from '../validation/approvalSchemas.js';

/** Notification center — every signed-in user, own notifications only. */
const router = Router();
router.use(requireDb, authenticate);

router.get('/', validateQuery(notificationsQuery), async (req, res) => {
  const { items, meta } = await listNotifications(req.user, req.validatedQuery);
  return ok(res, items, meta);
});

router.get('/unread-count', async (req, res) => ok(res, { unread: await unreadCount(req.user) }));

router.post('/read-all', async (req, res) => ok(res, await markAllRead(req.user)));

router.post('/:id/read', async (req, res) => {
  assertObjectId(req.params.id);
  return ok(res, await markRead(req.user, req.params.id));
});

export default router;
```

### `backend/src/socket/index.js`

**Purpose:** NEW. Authenticated Socket.IO server with user and role rooms.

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

export async function closeSocket() {
  if (io) {
    await new Promise((resolve) => io.close(() => resolve()));
    io = null;
  }
}
```

### `backend/src/server.js`

**Purpose:** UPDATED. Starts and stops Socket.IO.

```javascript
import http from 'node:http';
import { createApp } from './app.js';
import { connectWithRetry, disconnectDb } from './config/db.js';
import { assertValidEnv, env } from './config/env.js';
import { startAnnouncementExpiryJob, stopAnnouncementExpiryJob } from './services/expiryJob.js';
import { closeSocket, initSocket } from './socket/index.js';

assertValidEnv();

const app = createApp();
const server = http.createServer(app);
initSocket(server); // authenticated Socket.IO on the same port (Phase 4: live notifications)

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

### `backend/scripts/migrate-phase4.js`

**Purpose:** NEW. Database migration (defaults, indexes, report of unapproved published items).

```javascript
/**
 * Phase 4 database migration (idempotent — safe to run more than once).
 *   1. users.canApproveAnnouncements = false where missing (Super Admins must be explicitly authorised).
 *   2. announcements.approvalComment = '' where missing.
 *   3. Reports announcements whose status is approved/scheduled/published but have no recorded
 *      approval (they would fail the new "approved before publish" rule). They are NOT changed
 *      automatically — review them, then reject/re-submit through the app.
 *   4. Builds new indexes for approvallogs and notifications.
 * Existing approval-log entries are never modified (the log is append-only).
 * Usage:  npm run migrate:phase4
 */
import mongoose from 'mongoose';
import { env } from '../src/config/env.js';
import { ApprovalLog, Notification, User } from '../src/models/index.js';

async function main() {
  console.log(`[migrate] Connecting to ${env.mongodbUri.replace(/\/\/[^@]*@/, '//***@')}`);
  await mongoose.connect(env.mongodbUri, { serverSelectionTimeoutMS: 8000 });
  const db = mongoose.connection;

  const r1 = await db.collection('users').updateMany({ canApproveAnnouncements: { $exists: false } }, { $set: { canApproveAnnouncements: false } });
  console.log(`[migrate] users.canApproveAnnouncements default: ${r1.modifiedCount}`);

  const r2 = await db.collection('announcements').updateMany({ approvalComment: { $exists: false } }, { $set: { approvalComment: '' } });
  console.log(`[migrate] announcements.approvalComment default: ${r2.modifiedCount}`);

  const orphans = await db
    .collection('announcements')
    .find({ isDeleted: { $ne: true }, status: { $in: ['approved', 'scheduled', 'published'] }, $or: [{ approvedAt: null }, { approvedBy: null }] })
    .project({ title: 1, status: 1 })
    .toArray();
  if (orphans.length) {
    console.warn(`[migrate] WARNING: ${orphans.length} announcement(s) are ${orphans.map((o) => o.status).join('/')} without a recorded approval:`);
    for (const o of orphans) console.warn(`           - ${o._id}  ${o.status}  "${o.title}"`);
    console.warn('[migrate] They keep working, but cannot be saved again until reviewed. Ask the Principal to re-review them.');
  } else {
    console.log('[migrate] All approved/published announcements have a recorded approval.');
  }

  await ApprovalLog.syncIndexes();
  await Notification.syncIndexes();
  await User.syncIndexes();
  console.log('[migrate] Indexes synced (approvallogs, notifications, users)');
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

**Purpose:** UPDATED. Adds approver.admin@college.local (authorised Super Admin).

```javascript
/**
 * Creates one DEMO account per role so you can test role-based access locally:
 *   principal@college.local, staff@college.local, operator@college.local,
 *   viewer@college.local, disabled@college.local (isActive=false),
 *   approver.admin@college.local (Super Admin authorised to approve — Phase 4)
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

### `backend/scripts/verify-realtime.js`

**Purpose:** NEW. Live Socket.IO check against the running backend.

```javascript
/**
 * Live-notification check against the RUNNING backend (used by verify-phase4.ps1).
 *   staff submits → principal receives "notification:new" + "announcement:submitted"
 *   principal approves → staff receives "notification:new" (approved) + "announcement:approved"
 *   principal rejects → staff receives "notification:new" (rejected) + "announcement:rejected"
 * Env: API_URL (default http://localhost:5000/api), DEMO_PASSWORD (required)
 * Usage: node scripts/verify-realtime.js
 */
import { io } from 'socket.io-client';

const API = process.env.API_URL || 'http://localhost:5000/api';
const ORIGIN = new URL(API).origin;
const PASSWORD = process.env.DEMO_PASSWORD;
let failures = 0;

const pass = (m) => console.log(`  \x1b[32m[PASS]\x1b[0m ${m}`);
const fail = (m) => {
  failures += 1;
  console.log(`  \x1b[31m[FAIL]\x1b[0m ${m}`);
};

async function call(method, path, token, body) {
  const res = await fetch(`${API}${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'XMLHttpRequest', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`${method} ${path} → ${res.status} ${json?.error?.code || ''} ${json?.error?.message || ''}`);
  return json.data;
}

const login = async (email) => (await call('POST', '/auth/login', null, { email, password: PASSWORD })).accessToken;

function connect(token) {
  return new Promise((resolve, reject) => {
    const s = io(ORIGIN, { auth: { token }, transports: ['websocket'], reconnection: false, forceNew: true });
    s.once('session:ready', () => resolve(s));
    s.once('connect_error', (e) => reject(new Error(`socket refused: ${e?.data?.code || e.message}`)));
  });
}

function waitFor(socket, event, predicate, label, ms = 5000) {
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      socket.off(event, handler);
      fail(`${label} (no "${event}" within ${ms / 1000}s)`);
      resolve(null);
    }, ms);
    function handler(p) {
      if (!predicate(p)) return;
      clearTimeout(timer);
      socket.off(event, handler);
      pass(label);
      resolve(p);
    }
    socket.on(event, handler);
  });
}

function ist(hours) {
  const d = new Date(Date.now() + (hours + 5.5) * 3600e3);
  return d.toISOString().slice(0, 16);
}

async function main() {
  if (!PASSWORD) throw new Error('Set DEMO_PASSWORD');
  console.log('\nLive notifications (Socket.IO)');
  const [staffT, principalT] = await Promise.all([login('staff@college.local'), login('principal@college.local')]);

  try {
    const bad = io(ORIGIN, { auth: { token: 'invalid' }, transports: ['websocket'], reconnection: false, forceNew: true });
    await new Promise((resolve) => bad.once('connect_error', (e) => (e?.data?.code === 'INVALID_TOKEN' ? pass('Invalid token refused') : fail(`unexpected ${e?.data?.code}`), resolve())));
    bad.close();
  } catch (e) {
    fail(e.message);
  }

  const [staff, principal] = await Promise.all([connect(staffT), connect(principalT)]);
  pass('Staff and Principal sockets connected');

  const screens = await call('GET', '/screens?assignable=true&limit=50', staffT);
  const target = screens.find((s) => s.code === 'CSE-DEPT') || screens[0];
  const stamp = Date.now().toString().slice(-6);
  const make = async (n) => {
    const a = await call('POST', '/announcements', staffT, {
      title: `[verify-realtime ${stamp}] ${n}`,
      content: { text: `Realtime check ${n}` },
      category: 'general',
      targetScreens: [target._id],
      startAt: ist(1),
      endAt: ist(48),
    });
    return a;
  };

  // 1. submit → principal
  const a1 = await make('approve-me');
  const gotNote = waitFor(principal, 'notification:new', (n) => n.entityId === a1._id && n.type === 'announcement_submitted', 'Principal got live "awaiting approval" notification');
  const gotEvt = waitFor(principal, 'announcement:submitted', (e) => e.id === a1._id, 'Principal got live "announcement:submitted" event');
  await call('POST', `/announcements/${a1._id}/submit`, staffT);
  await Promise.all([gotNote, gotEvt]);

  // 2. approve → staff
  const okNote = waitFor(staff, 'notification:new', (n) => n.entityId === a1._id && n.type === 'announcement_approved', 'Staff got live "approved" notification');
  const okEvt = waitFor(staff, 'announcement:approved', (e) => e.id === a1._id, 'Staff got live "announcement:approved" event');
  await call('POST', `/approvals/${a1._id}/approve`, principalT, { comment: 'Realtime check' });
  await Promise.all([okNote, okEvt]);

  // 3. reject → staff
  const a2 = await make('reject-me');
  await call('POST', `/announcements/${a2._id}/submit`, staffT);
  const noNote = waitFor(staff, 'notification:new', (n) => n.entityId === a2._id && n.type === 'announcement_rejected', 'Staff got live "rejected" notification');
  const noEvt = waitFor(staff, 'announcement:rejected', (e) => e.id === a2._id && /Realtime/.test(e.reason), 'Staff got live "announcement:rejected" event with reason');
  await call('POST', `/approvals/${a2._id}/reject`, principalT, { reason: 'Realtime check rejection' });
  await Promise.all([noNote, noEvt]);

  staff.close();
  principal.close();
}

main()
  .catch((err) => fail(err.message))
  .finally(() => {
    console.log(failures ? `\n${failures} REALTIME CHECK(S) FAILED` : '\nALL REALTIME CHECKS PASSED');
    process.exit(failures ? 1 : 0);
  });
```

---

## Backend — tests

### `backend/tests/approvals.test.js`

**Purpose:** NEW. Approval workflow integration tests.

```javascript
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { Announcement, ApprovalLog, AuditLog, Campus, Department, Notification, Screen } from '../src/models/index.js';
import { toZonedInputValue } from '../src/utils/datetime.js';
import { bearer, createUser, startDb, stopDb } from './helpers/testUtils.js';

let app;
const u = {};
let screenId;
const TZ = 'Asia/Kolkata';
const inHours = (h) => toZonedInputValue(new Date(Date.now() + h * 3600e3), TZ);

before(async () => {
  await startDb();
  app = createApp();
  const campus = await Campus.create({ name: 'Main', code: 'MAIN' });
  const cse = await Department.create({ name: 'CSE', code: 'CSE', campus: campus._id });
  screenId = String(
    (await Screen.create({ name: 'CSE LED', code: 'CSE-1', campus: campus._id, departments: [cse._id], isDemo: true, dimensions: { widthPx: 256, heightPx: 64 } }))._id,
  );
  u.principal = await createUser({ role: 'principal', email: 'principal@t.local', name: 'Dr Principal' });
  u.principal2 = await createUser({ role: 'principal', email: 'vice@t.local', name: 'Vice Principal' });
  u.admin = await createUser({ role: 'super_admin', email: 'admin@t.local' });
  u.adminApprover = await createUser({ role: 'super_admin', email: 'approver@t.local', canApproveAnnouncements: true });
  u.staff = await createUser({ role: 'staff', email: 'staff@t.local', name: 'Staff Member', department: cse._id });
  u.staff2 = await createUser({ role: 'staff', email: 'staff2@t.local', department: cse._id });
  u.operator = await createUser({ role: 'led_operator', email: 'operator@t.local' });
  u.viewer = await createUser({ role: 'viewer', email: 'viewer@t.local' });
});
after(stopDb);

let seq = 0;
/** Create and submit an announcement through the real API; returns the pending announcement. */
async function makePending(author = u.staff, over = {}) {
  seq += 1;
  const body = {
    title: `Approval test ${seq}`,
    content: { text: `Message number ${seq}` },
    category: 'examination',
    priority: 'normal',
    targetScreens: [screenId],
    startAt: inHours(1),
    endAt: inHours(72),
    ...over,
  };
  const created = await request(app).post('/api/announcements').set(bearer(author)).send(body).expect(201);
  const sub = await request(app).post(`/api/announcements/${created.body.data._id}/submit`).set(bearer(author)).expect(200);
  assert.equal(sub.body.data.status, 'pending');
  return sub.body.data;
}

const approve = (user, id, body = {}) => request(app).post(`/api/approvals/${id}/approve`).set(bearer(user)).send(body);
const reject = (user, id, body) => request(app).post(`/api/approvals/${id}/reject`).set(bearer(user)).send(body);

// ---------------------------------------------------------------------------------------------
describe('unauthorized users cannot access approval endpoints', () => {
  let pendingId;
  before(async () => {
    pendingId = (await makePending())._id;
  });

  const endpoints = (id) => [
    ['get', '/api/approvals/summary'],
    ['get', '/api/approvals/pending'],
    ['get', '/api/approvals/history'],
    ['get', `/api/approvals/${id}`],
    ['post', `/api/approvals/${id}/approve`, {}],
    ['post', `/api/approvals/${id}/reject`, { reason: 'Not allowed to do this' }],
  ];

  it('no token → 401 on every endpoint', async () => {
    for (const [m, path, body] of endpoints(pendingId)) {
      const req = request(app)[m](path);
      await (body ? req.send(body) : req).expect(401);
    }
  });

  for (const who of ['staff', 'operator', 'viewer', 'admin']) {
    it(`${who} → 403 on every endpoint`, async () => {
      for (const [m, path, body] of endpoints(pendingId)) {
        const req = request(app)[m](path).set(bearer(u[who]));
        const res = await (body ? req.send(body) : req);
        assert.equal(res.status, 403, `${who} ${m} ${path}`);
      }
      const still = await Announcement.findById(pendingId);
      assert.equal(still.status, 'pending');
    });
  }

  it('denied attempts are audited', async () => {
    await new Promise((r) => setTimeout(r, 150));
    assert.ok(await AuditLog.exists({ action: 'access.denied', actor: u.staff._id }));
  });

  it('principal and authorised Super Admin can read the queue', async () => {
    await request(app).get('/api/approvals/pending').set(bearer(u.principal)).expect(200);
    await request(app).get('/api/approvals/pending').set(bearer(u.adminApprover)).expect(200);
  });
});

// ---------------------------------------------------------------------------------------------
describe('principal approves an announcement', () => {
  let pending;
  let res;
  before(async () => {
    pending = await makePending();
    res = await approve(u.principal, pending._id, { comment: 'Looks good — <b>approved</b>' });
  });

  it('returns 200 with status APPROVED and the reviewer recorded', () => {
    assert.equal(res.status, 200, JSON.stringify(res.body));
    const a = res.body.data.announcement;
    assert.equal(a.status, 'approved');
    assert.equal(a.approvedBy.email, 'principal@t.local');
    assert.ok(a.approvedAt);
    assert.equal(a.approvalComment, 'Looks good — approved'); // sanitised
    assert.equal(a.actions.canEdit, false);
    assert.equal(res.body.data.log.action, 'approved');
  });

  it('writes a complete approval log entry', async () => {
    const log = await ApprovalLog.findOne({ announcement: pending._id, action: 'approved' });
    assert.ok(log);
    assert.equal(String(log.submittedBy), String(u.staff._id));
    assert.equal(String(log.reviewedBy), String(u.principal._id)); // alias of actor
    assert.equal(log.actorRole, 'principal');
    assert.equal(log.fromStatus, 'pending');
    assert.equal(log.toStatus, 'approved');
    assert.equal(log.announcementTitle, pending.title);
    assert.ok(log.createdAt instanceof Date);
  });

  it('notifies the author and the LED operators', async () => {
    assert.ok(await Notification.exists({ recipient: u.staff._id, type: 'announcement_approved', entityId: pending._id }));
    assert.ok(await Notification.exists({ recipient: u.operator._id, type: 'announcement_ready_to_publish', entityId: pending._id }));
  });

  it('audits the decision', async () => {
    assert.ok(await AuditLog.exists({ action: 'announcement.approve', entityId: pending._id, actor: u.principal._id }));
  });

  it('cannot be approved or rejected twice (409 NOT_PENDING)', async () => {
    const again = await approve(u.principal2, pending._id).expect(409);
    assert.equal(again.body.error.code, 'NOT_PENDING');
    await reject(u.principal2, pending._id, { reason: 'Changed my mind' }).expect(409);
  });

  it('an LED operator can now see it (approved content)', async () => {
    await request(app).get(`/api/announcements/${pending._id}`).set(bearer(u.operator)).expect(200);
  });
});

// ---------------------------------------------------------------------------------------------
describe('principal rejects an announcement', () => {
  let pending;
  before(async () => {
    pending = await makePending();
  });

  it('requires a meaningful reason', async () => {
    const r1 = await reject(u.principal, pending._id, {}).expect(400);
    assert.equal(r1.body.error.details[0].field, 'reason');
    await reject(u.principal, pending._id, { reason: 'no' }).expect(400);
    await reject(u.principal, pending._id, { reason: '   <i></i>  ' }).expect(400);
    await reject(u.principal, pending._id, { reason: 'Valid reason', status: 'approved' }).expect(400);
    assert.equal((await Announcement.findById(pending._id)).status, 'pending');
  });

  it('rejects with a reason, logs it and notifies the author', async () => {
    const res = await reject(u.principal, pending._id, { reason: 'Please add the exam hall numbers' }).expect(200);
    assert.equal(res.body.data.announcement.status, 'rejected');
    assert.equal(res.body.data.announcement.rejectionReason, 'Please add the exam hall numbers');
    assert.equal(res.body.data.announcement.rejectedBy.email, 'principal@t.local');

    const log = await ApprovalLog.findOne({ announcement: pending._id, action: 'rejected' });
    assert.equal(log.reason, 'Please add the exam hall numbers');
    assert.equal(log.fromStatus, 'pending');
    assert.equal(log.toStatus, 'rejected');
    assert.equal(String(log.submittedBy), String(u.staff._id));

    const n = await Notification.findOne({ recipient: u.staff._id, type: 'announcement_rejected', entityId: pending._id });
    assert.match(n.message, /exam hall numbers/);
  });

  it('rejected content can never be published (model refuses it)', async () => {
    const doc = await Announcement.findById(pending._id);
    doc.status = 'published';
    await assert.rejects(() => doc.save(), /must be approved before it can be published/);
  });

  it('author fixes it (back to draft) and resubmits; the log says "resubmitted"', async () => {
    await request(app).put(`/api/announcements/${pending._id}`).set(bearer(u.staff)).send({ content: { text: 'Halls: A1–A4' } }).expect(200);
    const sub = await request(app).post(`/api/announcements/${pending._id}/submit`).set(bearer(u.staff)).expect(200);
    assert.equal(sub.body.data.status, 'pending');
    assert.ok(await ApprovalLog.exists({ announcement: pending._id, action: 'resubmitted' }));
    await approve(u.principal, pending._id).expect(200);
  });
});

// ---------------------------------------------------------------------------------------------
describe('self-approval and role rules', () => {
  it('staff attempts to approve SOMEONE ELSE\'s announcement → 403', async () => {
    const p = await makePending(u.staff2);
    const res = await approve(u.staff, p._id).expect(403);
    assert.equal(res.body.error.code, 'FORBIDDEN');
  });

  it('staff attempts to approve THEIR OWN announcement → 403 and it stays pending', async () => {
    const p = await makePending(u.staff);
    await approve(u.staff, p._id).expect(403);
    await reject(u.staff, p._id, { reason: 'Self rejection attempt' }).expect(403);
    assert.equal((await Announcement.findById(p._id)).status, 'pending');
  });

  it('an authorised Super Admin cannot approve their own announcement', async () => {
    const p = await makePending(u.adminApprover);
    const res = await approve(u.adminApprover, p._id).expect(403);
    assert.equal(res.body.error.code, 'SELF_APPROVAL_FORBIDDEN');
    const detail = await request(app).get(`/api/approvals/${p._id}`).set(bearer(u.adminApprover)).expect(200);
    assert.equal(detail.body.data.reviewBlockedReason.code, 'SELF_APPROVAL_FORBIDDEN');
    await approve(u.principal, p._id).expect(200); // someone else can
  });

  it('an authorised Super Admin can approve others\' announcements', async () => {
    const p = await makePending();
    const res = await approve(u.adminApprover, p._id).expect(200);
    assert.equal(res.body.data.announcement.approvedBy.email, 'approver@t.local');
  });

  it('a Principal may authorise their OWN emergency alert (logged as emergency_authorized)', async () => {
    const p = await makePending(u.principal, { category: 'emergency', title: 'Evacuate Block C', content: { text: 'Fire drill now' } });
    const res = await approve(u.principal, p._id).expect(200);
    assert.equal(res.body.data.log.action, 'emergency_authorized');
    const doc = await Announcement.findById(p._id);
    assert.equal(String(doc.emergencyAuthorizedBy), String(u.principal._id));
    assert.ok(await ApprovalLog.exists({ announcement: p._id, action: 'emergency_authorized' }));
  });

  it('a Principal cannot approve their own NON-emergency announcement', async () => {
    // Principal can only create emergency alerts, so craft one directly in the DB.
    const doc = await Announcement.create({
      title: 'Principal general notice', content: { text: 'x' }, category: 'general', createdBy: u.principal._id,
      status: 'pending', submittedAt: new Date(), targetScreens: [screenId], startAt: new Date(), endAt: new Date(Date.now() + 864e5),
    });
    const res = await approve(u.principal, doc._id).expect(403);
    assert.equal(res.body.error.code, 'SELF_APPROVAL_FORBIDDEN');
  });

  it('drafts, unknown ids and malformed ids are refused', async () => {
    const draft = (await request(app).post('/api/announcements').set(bearer(u.staff)).send({ title: 'Still a draft', content: { text: 'x' }, category: 'general' })).body.data;
    const r = await approve(u.principal, draft._id).expect(409);
    assert.equal(r.body.error.code, 'NOT_PENDING');
    await approve(u.principal, '000000000000000000000000').expect(404);
    await approve(u.principal, 'nope').expect(400);
  });

  it('a pending announcement whose window has ended cannot be approved', async () => {
    const doc = await Announcement.create({
      title: 'Too late', content: { text: 'x' }, createdBy: u.staff._id, status: 'pending', submittedAt: new Date(),
      targetScreens: [screenId], startAt: new Date(Date.now() - 2 * 864e5), endAt: new Date(Date.now() - 1000),
    });
    const res = await approve(u.principal, doc._id).expect(409);
    assert.ok(['NOT_PENDING', 'EXPIRED'].includes(res.body.error.code));
    assert.equal((await Announcement.findById(doc._id)).status, 'expired');
  });
});

// ---------------------------------------------------------------------------------------------
describe('review page, queue and dashboard', () => {
  it('review detail has everything the Principal needs', async () => {
    const p = await makePending();
    const res = await request(app).get(`/api/approvals/${p._id}`).set(bearer(u.principal)).expect(200);
    const { announcement: a, approvalHistory, reviewBlockedReason } = res.body.data;
    assert.equal(a.content.text, p.content.text);
    assert.equal(a.targetScreens[0].code, 'CSE-1');
    assert.equal(a.targetScreens[0].dimensions.heightPx, 64);
    assert.ok(a.startAt && a.endAt);
    assert.equal(a.createdBy.email, 'staff@t.local');
    assert.equal(a.actions.canApprove, true);
    assert.equal(reviewBlockedReason, null);
    assert.equal(approvalHistory[0].action, 'submitted');
    assert.equal(approvalHistory[0].submittedBy.name, 'Staff Member');
  });

  it('pending queue: only pending, oldest submission first, filters work', async () => {
    const res = await request(app).get('/api/approvals/pending?limit=50').set(bearer(u.principal)).expect(200);
    assert.ok(res.body.data.length > 0);
    assert.ok(res.body.data.every((a) => a.status === 'pending'));
    const times = res.body.data.map((a) => a.submittedAt);
    assert.deepEqual([...times].sort(), times);
    await request(app).get('/api/approvals/pending?sort=random').set(bearer(u.principal)).expect(400);
  });

  it('priority sort puts emergencies first, and the emergency filter works', async () => {
    await makePending(u.principal2, { category: 'emergency', title: 'Gas leak lab 3', content: { text: 'Avoid lab 3' } });
    await makePending(u.staff, { priority: 'high', title: 'High priority exam change', content: { text: 'Exam moved' } });
    const res = await request(app).get('/api/approvals/pending?sort=priority&limit=50').set(bearer(u.principal)).expect(200);
    assert.equal(res.body.data[0].isEmergency, true);
    const firstNonEmergency = res.body.data.find((a) => !a.isEmergency);
    assert.equal(firstNonEmergency.priority, 'high');
    const em = await request(app).get('/api/approvals/pending?emergency=true').set(bearer(u.principal)).expect(200);
    assert.ok(em.body.data.length >= 1 && em.body.data.every((a) => a.isEmergency));
  });

  it('dashboard summary counts and lists', async () => {
    const res = await request(app).get('/api/approvals/summary').set(bearer(u.principal)).expect(200);
    const d = res.body.data;
    assert.equal(d.counts.pending, await Announcement.countDocuments({ status: 'pending' }));
    assert.equal(d.counts.rejected, await Announcement.countDocuments({ status: 'rejected' }));
    assert.ok(d.counts.approvedTotal >= 4);
    assert.ok(d.counts.emergencyPending >= 1);
    assert.ok(d.counts.highPriorityPending >= 1);
    assert.ok(d.recentlySubmitted.length >= 1);
    assert.ok(d.emergencies.every((a) => a.isEmergency));
    assert.ok(d.myRecentDecisions.length >= 1);
    assert.ok(d.today.approved >= 1);
  });
});

// ---------------------------------------------------------------------------------------------
describe('approval history is recorded and cannot be modified', () => {
  it('history lists approvals and rejections with who submitted and who reviewed', async () => {
    const res = await request(app).get('/api/approvals/history?limit=50').set(bearer(u.principal)).expect(200);
    const rejected = res.body.data.find((e) => e.action === 'rejected');
    assert.ok(rejected);
    assert.equal(rejected.reviewedBy.name, 'Dr Principal');
    assert.equal(rejected.submittedBy.name, 'Staff Member');
    assert.equal(rejected.fromStatus, 'pending');
    assert.equal(rejected.toStatus, 'rejected');
    assert.ok(rejected.reason.length >= 5);
    assert.ok(rejected.at);
  });

  it('filters by action, reviewer and title', async () => {
    const r = await request(app).get('/api/approvals/history?action=rejected&limit=50').set(bearer(u.principal)).expect(200);
    assert.ok(r.body.data.every((e) => e.action === 'rejected'));
    const mine = await request(app).get('/api/approvals/history?mine=true&limit=50').set(bearer(u.adminApprover)).expect(200);
    assert.ok(mine.body.data.length >= 1 && mine.body.data.every((e) => e.reviewedBy?.name && e.reviewedBy._id === String(u.adminApprover._id)));
    const s = await request(app).get('/api/approvals/history?search=Evacuate').set(bearer(u.principal)).expect(200);
    assert.ok(s.body.data.length >= 1);
    await request(app).get('/api/approvals/history?action=deleted').set(bearer(u.principal)).expect(400);
  });

  it('log entries cannot be updated or deleted, even directly through the model', async () => {
    const log = await ApprovalLog.findOne({ action: 'rejected' });
    await assert.rejects(() => ApprovalLog.updateOne({ _id: log._id }, { reason: 'tampered' }), /append-only/);
    await assert.rejects(() => ApprovalLog.deleteMany({}), /append-only/);
    await assert.rejects(() => ApprovalLog.findOneAndUpdate({ _id: log._id }, { action: 'approved' }), /append-only/);
    log.reason = 'tampered';
    await assert.rejects(() => log.save(), /append-only/);
    assert.notEqual((await ApprovalLog.findById(log._id)).reason, 'tampered');
  });

  it('there is no API to modify or delete history', async () => {
    const log = await ApprovalLog.findOne();
    await request(app).put(`/api/approvals/history/${log._id}`).set(bearer(u.adminApprover)).send({ reason: 'x' }).expect(404);
    await request(app).delete(`/api/approvals/history/${log._id}`).set(bearer(u.adminApprover)).expect(404);
    await request(app).delete('/api/approvals/history').set(bearer(u.adminApprover)).expect(404);
  });
});

// ---------------------------------------------------------------------------------------------
describe('notifications', () => {
  it('Principal is notified of new pending approvals; unauthorised Super Admin is not', async () => {
    const p = await makePending();
    const recipients = (await Notification.find({ entityId: p._id, type: 'announcement_submitted' })).map((n) => String(n.recipient));
    for (const who of ['principal', 'principal2', 'adminApprover']) assert.ok(recipients.includes(String(u[who]._id)), who);
    for (const who of ['admin', 'staff', 'operator']) assert.ok(!recipients.includes(String(u[who]._id)), who);
  });

  it('notification history: own only, unread count, mark read, mark all read', async () => {
    const list = await request(app).get('/api/notifications?limit=50').set(bearer(u.staff)).expect(200);
    const types = list.body.data.map((n) => n.type);
    assert.ok(types.includes('announcement_approved') && types.includes('announcement_rejected'));
    assert.ok(list.body.meta.unreadCount >= 2);

    const first = list.body.data[0];
    await request(app).post(`/api/notifications/${first._id}/read`).set(bearer(u.staff)).expect(200);
    const count = await request(app).get('/api/notifications/unread-count').set(bearer(u.staff)).expect(200);
    assert.equal(count.body.data.unread, list.body.meta.unreadCount - 1);

    // Cannot touch someone else's notification
    await request(app).post(`/api/notifications/${first._id}/read`).set(bearer(u.staff2)).expect(404);
    const principalsN = await Notification.findOne({ recipient: u.principal._id });
    await request(app).post(`/api/notifications/${principalsN._id}/read`).set(bearer(u.staff)).expect(404);

    await request(app).post('/api/notifications/read-all').set(bearer(u.staff)).expect(200);
    const after = await request(app).get('/api/notifications?unread=true').set(bearer(u.staff)).expect(200);
    assert.equal(after.body.data.length, 0);
    await request(app).get('/api/notifications').expect(401);
  });
});

// ---------------------------------------------------------------------------------------------
describe('Super Admin approval authorisation (user management)', () => {
  it('another Super Admin can grant it; it applies immediately', async () => {
    const target = await createUser({ role: 'super_admin', email: 'grant-me@t.local' });
    const before = await request(app).get('/api/auth/profile').set(bearer(target)).expect(200);
    assert.ok(!before.body.data.permissions.includes('announcements:approve'));
    await request(app).put(`/api/users/${target._id}`).set(bearer(u.admin)).send({ canApproveAnnouncements: true }).expect(200);
    const after = await request(app).get('/api/auth/profile').set(bearer(target)).expect(200);
    assert.ok(after.body.data.permissions.includes('announcements:approve'));
    assert.equal(after.body.data.canApproveAnnouncements, true);
    assert.ok(await AuditLog.exists({ action: 'user.approval_authorisation', entityId: target._id }));
  });

  it('cannot grant it to yourself or to non-admin roles', async () => {
    const self = await request(app).put(`/api/users/${u.admin._id}`).set(bearer(u.admin)).send({ canApproveAnnouncements: true }).expect(403);
    assert.equal(self.body.error.code, 'CANNOT_CHANGE_OWN_APPROVAL');
    await request(app).put(`/api/users/${u.staff2._id}`).set(bearer(u.admin)).send({ canApproveAnnouncements: true }).expect(400);
  });
});
```

### `backend/tests/realtime.test.js`

**Purpose:** NEW. Real Socket.IO server and client tests.

```javascript
// Real-time notifications over a real Socket.IO server + client (in-memory MongoDB).
import assert from 'node:assert/strict';
import http from 'node:http';
import { after, before, describe, it } from 'node:test';
import { io as connect } from 'socket.io-client';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { Campus, Department, Screen } from '../src/models/index.js';
import { signAccessToken } from '../src/services/tokenService.js';
import { closeSocket, initSocket } from '../src/socket/index.js';
import { toZonedInputValue } from '../src/utils/datetime.js';
import { bearer, createUser, startDb, stopDb } from './helpers/testUtils.js';

let server;
let url;
const u = {};
const sockets = [];
let screenId;

function open(user, token = signAccessToken(user)) {
  const s = connect(url, { auth: { token }, transports: ['websocket'], reconnection: false, forceNew: true });
  sockets.push(s);
  return s;
}

function once(socket, event, predicate = () => true, ms = 4000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      socket.off(event, handler);
      reject(new Error(`Timed out waiting for "${event}"`));
    }, ms);
    function handler(payload) {
      if (!predicate(payload)) return;
      clearTimeout(timer);
      socket.off(event, handler);
      resolve(payload);
    }
    socket.on(event, handler);
  });
}

/** Resolve if the event does NOT arrive within ms. */
function never(socket, event, predicate = () => true, ms = 800) {
  return new Promise((resolve, reject) => {
    const handler = (p) => predicate(p) && reject(new Error(`Unexpected "${event}"`));
    socket.on(event, handler);
    setTimeout(() => {
      socket.off(event, handler);
      resolve();
    }, ms);
  });
}

before(async () => {
  await startDb();
  server = http.createServer(createApp());
  initSocket(server);
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  url = `http://127.0.0.1:${server.address().port}`;

  const campus = await Campus.create({ name: 'Main', code: 'MAIN' });
  const cse = await Department.create({ name: 'CSE', code: 'CSE', campus: campus._id });
  screenId = String((await Screen.create({ name: 'CSE LED', code: 'CSE-1', campus: campus._id, departments: [cse._id], dimensions: { widthPx: 256, heightPx: 64 } }))._id);
  u.principal = await createUser({ role: 'principal', email: 'p@rt.local' });
  u.staff = await createUser({ role: 'staff', email: 's@rt.local', department: cse._id });
  u.staff2 = await createUser({ role: 'staff', email: 's2@rt.local', department: cse._id });
  u.operator = await createUser({ role: 'led_operator', email: 'o@rt.local' });
});

after(async () => {
  for (const s of sockets) s.disconnect();
  await closeSocket(); // also closes the HTTP server
  await stopDb();
});

let seq = 0;
async function submit(author) {
  seq += 1;
  const body = {
    title: `Realtime ${seq}`,
    content: { text: `Live message ${seq}` },
    category: 'general',
    targetScreens: [screenId],
    startAt: toZonedInputValue(new Date(Date.now() + 3600e3), 'Asia/Kolkata'),
    endAt: toZonedInputValue(new Date(Date.now() + 48 * 3600e3), 'Asia/Kolkata'),
  };
  const c = await request(server).post('/api/announcements').set(bearer(author)).send(body).expect(201);
  await request(server).post(`/api/announcements/${c.body.data._id}/submit`).set(bearer(author)).expect(200);
  return c.body.data;
}

describe('Socket.IO authentication', () => {
  it('refuses connections without a token', async () => {
    const s = connect(url, { transports: ['websocket'], reconnection: false, forceNew: true });
    sockets.push(s);
    const err = await once(s, 'connect_error');
    assert.equal(err.data?.code, 'UNAUTHORIZED');
  });

  it('refuses invalid tokens', async () => {
    const s = open(u.staff, 'not-a-real-token');
    const err = await once(s, 'connect_error');
    assert.equal(err.data?.code, 'INVALID_TOKEN');
  });

  it('accepts a valid token and confirms the session', async () => {
    const s = open(u.staff);
    const ready = await once(s, 'session:ready');
    assert.equal(ready.userId, String(u.staff._id));
  });
});

describe('live notifications', () => {
  let principalSocket;
  let staffSocket;
  let staff2Socket;
  let operatorSocket;

  before(async () => {
    principalSocket = open(u.principal);
    staffSocket = open(u.staff);
    staff2Socket = open(u.staff2);
    operatorSocket = open(u.operator);
    await Promise.all([principalSocket, staffSocket, staff2Socket, operatorSocket].map((s) => once(s, 'session:ready')));
  });

  it('Principal receives a live notification when an announcement is submitted', async () => {
    const waitNote = once(principalSocket, 'notification:new', (n) => n.type === 'announcement_submitted');
    const waitEvent = once(principalSocket, 'announcement:submitted');
    const ann = await submit(u.staff);
    const note = await waitNote;
    const evt = await waitEvent;
    assert.match(note.message, new RegExp(ann.title));
    assert.equal(evt.id, String(ann._id));
  });

  it('author receives a live "approved" notification; operators get "ready to publish"', async () => {
    const ann = await submit(u.staff);
    const staffNote = once(staffSocket, 'notification:new', (n) => n.type === 'announcement_approved' && n.entityId === String(ann._id));
    const staffEvent = once(staffSocket, 'announcement:approved', (e) => e.id === String(ann._id));
    const opNote = once(operatorSocket, 'notification:new', (n) => n.type === 'announcement_ready_to_publish');
    const opEvent = once(operatorSocket, 'announcement:approved', (e) => e.id === String(ann._id));
    // Another staff member must NOT receive the author's notification
    const privacy = never(staff2Socket, 'notification:new', (n) => n.entityId === String(ann._id));

    await request(server).post(`/api/approvals/${ann._id}/approve`).set(bearer(u.principal)).send({}).expect(200);
    await Promise.all([staffNote, staffEvent, opNote, opEvent, privacy]);
  });

  it('author receives a live "rejected" notification with the reason', async () => {
    const ann = await submit(u.staff);
    const note = once(staffSocket, 'notification:new', (n) => n.type === 'announcement_rejected' && n.entityId === String(ann._id));
    const evt = once(staffSocket, 'announcement:rejected', (e) => e.id === String(ann._id));
    await request(server).post(`/api/approvals/${ann._id}/reject`).set(bearer(u.principal)).send({ reason: 'Wrong venue listed' }).expect(200);
    assert.match((await note).message, /Wrong venue listed/);
    assert.equal((await evt).reason, 'Wrong venue listed');
  });

  it('live notifications are also stored (notification history)', async () => {
    const res = await request(server).get('/api/notifications?limit=50').set(bearer(u.staff)).expect(200);
    const types = res.body.data.map((n) => n.type);
    assert.ok(types.includes('announcement_approved') && types.includes('announcement_rejected'));
  });
});
```

### `backend/tests/announcementPolicy.test.js`

**Purpose:** UPDATED. Approval and publish rule matrices.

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
const ann = (status, { mine = true, isEmergency = false } = {}) => ({ status, createdBy: mine ? ME : OTHER, isEmergency });

/** Minimal evaluator for the filter shapes visibilityFilter() returns. */
function matches(filter, doc) {
  if (filter._id === null) return false;
  if (!filter.$or) return true;
  return filter.$or.some((c) => {
    if (c.createdBy) return String(doc.createdBy) === String(c.createdBy);
    if (c.status?.$in) return c.status.$in.includes(doc.status);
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
        return mine || status === 'published';
      case 'led_operator':
        return ['approved', 'scheduled', 'published'].includes(status);
      case 'viewer':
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

  it('unknown roles see nothing', () => {
    assert.deepEqual(visibilityFilter(user('hacker')), { _id: null });
    assert.equal(canView(user('hacker'), ann('published')), false);
  });
});

// ------------------------------------------------------------------ edit / delete / submit
describe('who can edit, delete and submit', () => {
  const editable = ['draft', 'rejected'];
  const mayChange = (role, mine) => role === 'super_admin' || (role === 'staff' && mine);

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

### `backend/tests/announcements.test.js`

**Purpose:** UPDATED. Fixtures carry a recorded approval; notification recipients.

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
    ['image content (Phase 7)', (b) => (b.contentType = 'image'), 'contentType'],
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

### `backend/tests/api.integration.test.js`

**Purpose:** UPDATED. Fixtures carry a recorded approval.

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
    status: 'published', approvedBy: author._id, approvedAt: new Date(Date.now() - 864e5), publishedAt: new Date(), targetScreens: [sim._id],
  });
  await Announcement.create({
    title: 'Expired notice', content: { text: 'Old' }, createdBy: author._id, status: 'published',
    approvedBy: author._id, approvedAt: new Date(Date.now() - 864e5), publishedAt: new Date(Date.now() - 7200e3), endAt: new Date(Date.now() - 3600e3), targetScreens: [sim._id],
  });
  await Announcement.create({ title: 'Pending notice', content: { text: 'Wait' }, createdBy: author._id, status: 'pending' });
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

### `backend/tests/rbac.test.js`

**Purpose:** UPDATED. Super Admin approval needs authorisation.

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
  u.adminApprover = await createUser({ role: 'super_admin', email: 'admin.approver@test.local', canApproveAnnouncements: true });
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

  // Phase 4: approval powers need explicit authorisation for Super Admins (adminApprover).
  const expectations = {
    approve: { admin: 403, adminApprover: 200, principal: 200, staff: 403, operator: 403, viewer: 403 },
    publish: { admin: 200, adminApprover: 200, principal: 403, staff: 403, operator: 200, viewer: 403 },
    emergency: { admin: 403, adminApprover: 200, principal: 200, staff: 403, operator: 403, viewer: 403 },
    create: { admin: 200, adminApprover: 200, principal: 403, staff: 200, operator: 403, viewer: 403 },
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

---

## Frontend — realtime and shared

### `frontend/src/realtime/RealtimeContext.js`

**Purpose:** NEW. Context, useRealtime and useLiveEvent hooks.

```javascript
import { createContext, useContext, useEffect, useRef } from 'react';

/** { connected, unreadCount, setUnreadCount, subscribe(event, handler) → unsubscribe } */
export const RealtimeContext = createContext(null);

export function useRealtime() {
  const ctx = useContext(RealtimeContext);
  if (!ctx) throw new Error('useRealtime must be used inside <RealtimeProvider>');
  return ctx;
}

/**
 * Run `handler` whenever one of `events` arrives over Socket.IO.
 * The latest handler is always used, so callers need not memoise it.
 */
export function useLiveEvent(events, handler) {
  const { subscribe } = useRealtime();
  const ref = useRef(handler);
  ref.current = handler;
  const key = Array.isArray(events) ? events.join('|') : events;
  useEffect(() => {
    const list = key.split('|');
    const offs = list.map((e) => subscribe(e, (payload) => ref.current(payload, e)));
    return () => offs.forEach((off) => off());
  }, [key, subscribe]);
}
```

### `frontend/src/realtime/RealtimeProvider.jsx`

**Purpose:** NEW. Socket.IO connection with token refresh, unread count, toasts and an event bus.

```jsx
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { io } from 'socket.io-client';
import { API_BASE_URL, refreshSession } from '../api/client.js';
import { notificationsApi } from '../api/endpoints.js';
import { notifySessionExpired, tokenStore } from '../auth/tokenStore.js';
import { useAuth } from '../auth/useAuth.js';
import { useToast } from '../components/ui/ToastContext.js';
import { RealtimeContext } from './RealtimeContext.js';

/**
 * Socket.IO server URL: VITE_SOCKET_URL, else the API origin (VITE_API_URL without "/api"),
 * else the page origin (development: Vite proxies /socket.io to the backend).
 */
function socketUrl() {
  if (import.meta.env.VITE_SOCKET_URL) return import.meta.env.VITE_SOCKET_URL;
  if (/^https?:\/\//.test(API_BASE_URL)) return new URL(API_BASE_URL).origin;
  return window.location.origin;
}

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
    for (const event of ['announcement:submitted', 'announcement:approved', 'announcement:rejected']) {
      socket.on(event, (payload) => dispatch(event, payload));
    }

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

### `frontend/src/main.jsx`

**Purpose:** UPDATED. Wraps the app in RealtimeProvider.

```jsx
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App.jsx';
import { AuthProvider } from './auth/AuthProvider.jsx';
import { ToastProvider } from './components/ui/ToastProvider.jsx';
import { RealtimeProvider } from './realtime/RealtimeProvider.jsx';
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

### `frontend/src/api/endpoints.js`

**Purpose:** UPDATED. approvalsApi and notificationsApi.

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
};

export const simulatorApi = {
  content: (screenId, config) => get(`/simulator/screens/${screenId}/content`, config),
};
```

### `frontend/src/components/layout/AppLayout.jsx`

**Purpose:** UPDATED. Approvals navigation and a notification bell with an unread badge.

```jsx
import { Bell, ClipboardCheck, LayoutDashboard, LogOut, Megaphone, Monitor, MonitorPlay, UserCircle2, Users } from 'lucide-react';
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
  { to: '/screens', label: 'Screens', icon: Monitor, perm: PERM.SCREENS_READ, mobile: true },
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

### `frontend/src/components/ui/Form.jsx`

**Purpose:** UPDATED. success button variant.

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
    success: 'bg-emerald-600 text-white hover:bg-emerald-700',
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

### `frontend/src/utils/announcementMeta.js`

**Purpose:** UPDATED. Approval action labels and colours.

```javascript
// Labels and colours for announcement enums. Values mirror backend/src/config/constants.js.

export const CATEGORIES = [
  { value: 'examination', label: 'Examination' },
  { value: 'holidays', label: 'Holiday' },
  { value: 'college_events', label: 'College Events' },
  { value: 'placements', label: 'Placement' },
  { value: 'department_notices', label: 'Department Notice' },
  { value: 'general', label: 'General' },
  { value: 'emergency', label: 'Emergency' },
];

export const PRIORITIES = [
  { value: 'low', label: 'Low' },
  { value: 'normal', label: 'Normal' },
  { value: 'high', label: 'High' },
];

export const STATUSES = [
  { value: 'draft', label: 'Draft', cls: 'bg-slate-100 text-slate-700 ring-slate-200' },
  { value: 'pending', label: 'Pending', cls: 'bg-amber-50 text-amber-800 ring-amber-200' },
  { value: 'approved', label: 'Approved', cls: 'bg-sky-50 text-sky-800 ring-sky-200' },
  { value: 'rejected', label: 'Rejected', cls: 'bg-red-50 text-red-700 ring-red-200' },
  { value: 'scheduled', label: 'Scheduled', cls: 'bg-violet-50 text-violet-800 ring-violet-200' },
  { value: 'published', label: 'Published', cls: 'bg-emerald-50 text-emerald-800 ring-emerald-200' },
  { value: 'expired', label: 'Expired', cls: 'bg-zinc-100 text-zinc-500 ring-zinc-200' },
];

export const SORTS = [
  { value: 'newest', label: 'Newest first' },
  { value: 'oldest', label: 'Oldest first' },
  { value: 'start_asc', label: 'Start date (soonest)' },
  { value: 'start_desc', label: 'Start date (latest)' },
  { value: 'updated', label: 'Recently updated' },
  { value: 'title', label: 'Title A–Z' },
];

export const categoryLabel = (v) => CATEGORIES.find((c) => c.value === v)?.label || v;
export const statusMeta = (v) => STATUSES.find((s) => s.value === v) || { value: v, label: v, cls: STATUSES[0].cls };
export const priorityLabel = (v) => (v === 'emergency' ? 'Emergency' : PRIORITIES.find((p) => p.value === v)?.label || v);

export const HISTORY_LABELS = {
  'announcement.create': 'Created draft',
  'announcement.update': 'Edited',
  'announcement.delete': 'Deleted',
  'announcement.submit': 'Submitted for approval',
  'announcement.expire': 'Expired automatically',
  submitted: 'Submitted (workflow)',
  resubmitted: 'Resubmitted (workflow)',
  approved: 'Approved',
  rejected: 'Rejected',
  emergency_authorized: 'Emergency authorised',
  'announcement.approve': 'Approved',
  'announcement.reject': 'Rejected',
  'announcement.emergency_authorize': 'Emergency authorised',
};

export const APPROVAL_ACTIONS = [
  { value: 'approved', label: 'Approved', cls: 'bg-emerald-50 text-emerald-800 ring-emerald-200' },
  { value: 'emergency_authorized', label: 'Emergency authorised', cls: 'bg-red-50 text-red-700 ring-red-200' },
  { value: 'rejected', label: 'Rejected', cls: 'bg-red-50 text-red-700 ring-red-200' },
  { value: 'submitted', label: 'Submitted', cls: 'bg-amber-50 text-amber-800 ring-amber-200' },
  { value: 'resubmitted', label: 'Resubmitted', cls: 'bg-amber-50 text-amber-800 ring-amber-200' },
];
export const approvalActionMeta = (v) => APPROVAL_ACTIONS.find((a) => a.value === v) || { value: v, label: v, cls: 'bg-slate-100 text-slate-600 ring-slate-200' };
```

### `frontend/.env.example`

**Purpose:** UPDATED. VITE_SOCKET_URL.

```ini
# Leave empty in development: Vite proxies /api to http://localhost:5000.
# In production set to your backend URL, e.g. https://smart-campus-api.onrender.com/api
VITE_API_URL=

# Socket.IO server (Phase 4). Leave empty: defaults to the origin of VITE_API_URL,
# or to this site in development (Vite proxies /socket.io).
VITE_SOCKET_URL=
```

### `frontend/src/App.jsx`

**Purpose:** UPDATED. Approval and notification routes.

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

---

## Frontend — pages

### `frontend/src/pages/approvals/ApprovalDashboardPage.jsx`

**Purpose:** NEW. Principal Dashboard.

```jsx
import { AlertTriangle, CheckCircle2, ChevronRight, ClipboardCheck, Clock, Flame, History, Inbox, XCircle } from 'lucide-react';
import { Link } from 'react-router-dom';
import { approvalsApi } from '../../api/endpoints.js';
import { useAuth } from '../../auth/useAuth.js';
import { AnnouncementStatusBadge, CategoryBadge, PriorityBadge } from '../../components/announcements/AnnouncementBadges.jsx';
import { Card, StatCard } from '../../components/ui/Card.jsx';
import { EmptyState, ErrorState, LoadingState } from '../../components/ui/States.jsx';
import { useApi } from '../../hooks/useApi.js';
import { useLiveEvent, useRealtime } from '../../realtime/RealtimeContext.js';
import { approvalActionMeta } from '../../utils/announcementMeta.js';
import { formatWindow } from '../../utils/datetime.js';
import { timeAgo } from '../../utils/format.js';

function QueueList({ items, empty }) {
  if (!items?.length) return <p className="py-4 text-center text-sm text-slate-500">{empty}</p>;
  return (
    <ul className="divide-y divide-slate-100">
      {items.map((a) => (
        <li key={a._id}>
          <Link to={`/approvals/${a._id}`} className="flex items-center gap-3 py-3 hover:bg-slate-50 sm:px-2">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap gap-1.5">
                <CategoryBadge category={a.category} />
                <PriorityBadge priority={a.priority} />
              </div>
              <p className="mt-1 truncate text-sm font-semibold text-slate-900">{a.title}</p>
              <p className="truncate text-xs text-slate-500">
                {a.createdBy?.name} · submitted {timeAgo(a.submittedAt)} · {formatWindow(a.startAt, a.endAt)}
              </p>
            </div>
            <ChevronRight className="h-4 w-4 shrink-0 text-slate-300" aria-hidden />
          </Link>
        </li>
      ))}
    </ul>
  );
}

/** Principal's home for approvals: workload at a glance, urgent items first. */
export default function ApprovalDashboardPage() {
  const { user } = useAuth();
  const { connected } = useRealtime();
  const summary = useApi((opts) => approvalsApi.summary(opts), [], { pollMs: 60000 });

  // Live: refresh when anything is submitted, approved or rejected.
  useLiveEvent(['announcement:submitted', 'announcement:approved', 'announcement:rejected'], () => summary.reload());

  if (summary.loading) return <LoadingState label="Loading approvals…" />;
  if (summary.error) return <ErrorState error={summary.error} onRetry={summary.reload} />;
  const d = summary.data;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900 sm:text-2xl">Approvals</h1>
          <p className="flex items-center gap-2 text-sm text-slate-500">
            Welcome, {user.name}.
            <span className={`inline-flex items-center gap-1 text-xs ${connected ? 'text-emerald-600' : 'text-slate-400'}`}>
              <span className={`h-1.5 w-1.5 rounded-full ${connected ? 'bg-emerald-500' : 'bg-slate-300'}`} aria-hidden />
              {connected ? 'Live updates on' : 'Live updates off'}
            </span>
          </p>
        </div>
        <div className="flex gap-2">
          <Link to="/approvals/history" className="inline-flex items-center gap-1.5 rounded-lg bg-white px-3 py-2.5 text-sm font-medium text-slate-700 ring-1 ring-slate-200 hover:bg-slate-50">
            <History className="h-4 w-4" aria-hidden /> History
          </Link>
          <Link to="/approvals/pending" className="inline-flex items-center gap-1.5 rounded-lg bg-navy-900 px-4 py-2.5 text-sm font-medium text-white hover:bg-navy-800">
            <ClipboardCheck className="h-4 w-4" aria-hidden /> Review queue
          </Link>
        </div>
      </div>

      {d.counts.emergencyPending > 0 && (
        <Link
          to="/approvals/pending?emergency=true&sort=priority"
          className="flex items-center gap-3 rounded-2xl bg-red-600 p-4 text-white shadow-sm hover:bg-red-700"
        >
          <AlertTriangle className="h-6 w-6 shrink-0" aria-hidden />
          <div className="flex-1">
            <p className="font-semibold">
              {d.counts.emergencyPending} emergency alert{d.counts.emergencyPending > 1 ? 's' : ''} awaiting authorisation
            </p>
            <p className="text-sm text-red-100">Review now. Emergency alerts override normal screen content once published.</p>
          </div>
          <ChevronRight className="h-5 w-5" aria-hidden />
        </Link>
      )}

      <section className="grid grid-cols-2 gap-3 lg:grid-cols-5" aria-label="Approval statistics">
        <StatCard label="Pending" value={d.counts.pending} icon={Clock} tone="amber" hint="Awaiting your review" />
        <StatCard label="High priority" value={d.counts.highPriorityPending} icon={Flame} tone="red" hint="Pending, high priority" />
        <StatCard label="Emergency" value={d.counts.emergencyPending} icon={AlertTriangle} tone="red" hint="Awaiting authorisation" />
        <StatCard label="Approved" value={d.counts.approvedTotal} icon={CheckCircle2} tone="green" hint={`${d.today.approved} today`} />
        <StatCard label="Rejected" value={d.counts.rejected} icon={XCircle} tone="slate" hint={`${d.today.rejected} today`} />
      </section>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Emergency alerts awaiting authorisation">
          <QueueList items={d.emergencies} empty="No emergency alerts waiting." />
        </Card>
        <Card title="High-priority announcements">
          <QueueList items={d.highPriority} empty="No high-priority items waiting." />
        </Card>
        <Card
          title="Recently submitted"
          action={<Link to="/approvals/pending?sort=newest" className="text-xs font-medium text-navy-700 hover:underline">View all</Link>}
        >
          {d.recentlySubmitted.length ? (
            <QueueList items={d.recentlySubmitted} />
          ) : (
            <EmptyState icon={Inbox} title="All caught up" description="New submissions appear here instantly." />
          )}
        </Card>
        <Card title="Your recent decisions">
          {d.myRecentDecisions.length === 0 ? (
            <p className="py-4 text-center text-sm text-slate-500">You haven't reviewed anything yet.</p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {d.myRecentDecisions.map((e) => {
                const m = approvalActionMeta(e.action);
                return (
                  <li key={e._id} className="flex items-start gap-3 py-3">
                    <span className={`mt-0.5 shrink-0 rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${m.cls}`}>{m.label}</span>
                    <div className="min-w-0 flex-1">
                      <Link to={`/announcements/${e.announcementId}`} className="block truncate text-sm font-medium text-slate-800 hover:underline">
                        {e.announcementTitle}
                      </Link>
                      {e.reason && <p className="truncate text-xs text-red-700">{e.reason}</p>}
                      <p className="text-xs text-slate-400">
                        {e.submittedBy?.name ? `by ${e.submittedBy.name} · ` : ''}
                        {timeAgo(e.at)}
                      </p>
                    </div>
                    {e.currentStatus && <AnnouncementStatusBadge status={e.currentStatus} />}
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}
```

### `frontend/src/pages/approvals/PendingApprovalsPage.jsx`

**Purpose:** NEW. Pending approvals queue.

```jsx
import { AlertTriangle, ArrowLeft, CalendarClock, ChevronRight, ClipboardCheck, Monitor, Search, User } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { approvalsApi } from '../../api/endpoints.js';
import { CategoryBadge, PriorityBadge } from '../../components/announcements/AnnouncementBadges.jsx';
import { Button, SelectInput, TextInput } from '../../components/ui/Form.jsx';
import { EmptyState, ErrorState, LoadingState } from '../../components/ui/States.jsx';
import { useApi } from '../../hooks/useApi.js';
import { useLiveEvent } from '../../realtime/RealtimeContext.js';
import { CATEGORIES } from '../../utils/announcementMeta.js';
import { formatWindow } from '../../utils/datetime.js';
import { timeAgo } from '../../utils/format.js';

const SORTS = [
  { value: 'oldest', label: 'Oldest first (fair queue)' },
  { value: 'priority', label: 'Priority (emergency first)' },
  { value: 'newest', label: 'Newest first' },
  { value: 'start_asc', label: 'Starts soonest' },
];

export default function PendingApprovalsPage() {
  const [params, setParams] = useSearchParams();
  const page = Number(params.get('page')) || 1;
  const sort = params.get('sort') || 'oldest';
  const category = params.get('category') || '';
  const emergency = params.get('emergency') === 'true';
  const [search, setSearch] = useState(params.get('search') || '');

  const setParam = (k, v) => {
    const next = new URLSearchParams(params);
    if (v) next.set(k, v);
    else next.delete(k);
    if (k !== 'page') next.delete('page');
    setParams(next, { replace: true });
  };

  useEffect(() => {
    const t = setTimeout(() => {
      if ((params.get('search') || '') !== search.trim()) setParam('search', search.trim());
    }, 350);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search]);

  const list = useApi(
    (opts) =>
      approvalsApi.pending(
        {
          page,
          limit: 10,
          sort,
          category: category || undefined,
          emergency: emergency ? 'true' : undefined,
          search: params.get('search') || undefined,
        },
        opts,
      ),
    [params.toString()],
  );
  useLiveEvent(['announcement:submitted', 'announcement:approved', 'announcement:rejected'], () => list.reload());

  return (
    <div className="space-y-4">
      <Link to="/approvals" className="inline-flex items-center gap-1 text-sm font-medium text-navy-700 hover:underline">
        <ArrowLeft className="h-4 w-4" aria-hidden /> Approvals dashboard
      </Link>
      <div>
        <h1 className="text-xl font-bold text-slate-900 sm:text-2xl">Pending approvals</h1>
        <p className="text-sm text-slate-500">{list.meta ? `${list.meta.total} waiting for review` : 'Announcements waiting for your decision'}</p>
      </div>

      <div className="grid gap-2 sm:grid-cols-[1fr_auto_auto]">
        <label className="relative">
          <span className="sr-only">Search pending</span>
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden />
          <TextInput type="search" placeholder="Search title or message" value={search} onChange={(e) => setSearch(e.target.value)} className="pl-9" />
        </label>
        <SelectInput aria-label="Category" value={category} onChange={(e) => setParam('category', e.target.value)}>
          <option value="">All categories</option>
          {CATEGORIES.map((c) => (
            <option key={c.value} value={c.value}>{c.label}</option>
          ))}
        </SelectInput>
        <SelectInput aria-label="Sort" value={sort} onChange={(e) => setParam('sort', e.target.value === 'oldest' ? '' : e.target.value)}>
          {SORTS.map((s) => (
            <option key={s.value} value={s.value}>{s.label}</option>
          ))}
        </SelectInput>
      </div>
      <label className="inline-flex items-center gap-2 text-sm text-slate-700">
        <input type="checkbox" className="h-4 w-4 rounded border-slate-300" checked={emergency} onChange={(e) => setParam('emergency', e.target.checked ? 'true' : '')} />
        Emergency alerts only
      </label>

      {list.loading && <LoadingState label="Loading queue…" />}
      {list.error && <ErrorState error={list.error} onRetry={list.reload} />}
      {list.data?.length === 0 && (
        <EmptyState icon={ClipboardCheck} title="Nothing waiting" description="New submissions appear here automatically." />
      )}

      {list.data?.length > 0 && (
        <ul className="space-y-3">
          {list.data.map((a) => (
            <li key={a._id}>
              <Link
                to={`/approvals/${a._id}`}
                className={`block rounded-2xl bg-white p-4 shadow-sm ring-1 transition hover:ring-navy-300 ${a.isEmergency ? 'ring-2 ring-red-400' : 'ring-slate-200/70'}`}
              >
                <div className="flex items-start gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {a.isEmergency && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-red-600 px-2 py-0.5 text-xs font-bold text-white">
                          <AlertTriangle className="h-3 w-3" aria-hidden /> Needs authorisation
                        </span>
                      )}
                      <CategoryBadge category={a.category} />
                      <PriorityBadge priority={a.priority} />
                    </div>
                    <p className="mt-1.5 truncate font-semibold text-slate-900">{a.title}</p>
                    <p className="line-clamp-2 text-sm text-slate-600">{a.content?.text}</p>
                    <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500">
                      <span className="inline-flex items-center gap-1"><User className="h-3.5 w-3.5" aria-hidden />{a.createdBy?.name} · {timeAgo(a.submittedAt)}</span>
                      <span className="inline-flex items-center gap-1"><CalendarClock className="h-3.5 w-3.5" aria-hidden />{formatWindow(a.startAt, a.endAt)}</span>
                      <span className="inline-flex items-center gap-1"><Monitor className="h-3.5 w-3.5" aria-hidden />{a.targetScreens?.map((s) => s.name).join(', ')}</span>
                    </div>
                    {!a.actions?.canApprove && <p className="mt-2 text-xs font-medium text-amber-700">You cannot review this one (e.g. you submitted it).</p>}
                  </div>
                  <span className="hidden shrink-0 items-center gap-1 rounded-lg bg-navy-900 px-3 py-1.5 text-xs font-medium text-white sm:inline-flex">
                    Review <ChevronRight className="h-3.5 w-3.5" aria-hidden />
                  </span>
                  <ChevronRight className="h-4 w-4 shrink-0 text-slate-300 sm:hidden" aria-hidden />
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

### `frontend/src/pages/approvals/AnnouncementReviewPage.jsx`

**Purpose:** NEW. Review page with LED preview, screens, schedule, history, and approve/reject dialogs.

```jsx
import { AlertTriangle, ArrowLeft, CalendarClock, CheckCircle2, Info, MapPin, Monitor, User, XCircle } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { approvalsApi } from '../../api/endpoints.js';
import { roleLabel } from '../../auth/permissions.js';
import { AnnouncementStatusBadge, CategoryBadge, PriorityBadge } from '../../components/announcements/AnnouncementBadges.jsx';
import LedPreview from '../../components/announcements/LedPreview.jsx';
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

### `frontend/src/pages/approvals/ApprovalHistoryPage.jsx`

**Purpose:** NEW. Read-only approval history (table on desktop, cards on phones).

```jsx
import { ArrowLeft, History, Lock, Search } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { approvalsApi } from '../../api/endpoints.js';
import { roleLabel } from '../../auth/permissions.js';
import { AnnouncementStatusBadge } from '../../components/announcements/AnnouncementBadges.jsx';
import { Button, SelectInput, TextInput } from '../../components/ui/Form.jsx';
import { EmptyState, ErrorState, LoadingState } from '../../components/ui/States.jsx';
import { useApi } from '../../hooks/useApi.js';
import { useLiveEvent } from '../../realtime/RealtimeContext.js';
import { APPROVAL_ACTIONS, approvalActionMeta } from '../../utils/announcementMeta.js';
import { formatCollege } from '../../utils/datetime.js';

/** Read-only, append-only record of every submission and decision. */
export default function ApprovalHistoryPage() {
  const [params, setParams] = useSearchParams();
  const page = Number(params.get('page')) || 1;
  const action = params.get('action') || '';
  const mine = params.get('mine') === 'true';
  const from = params.get('from') || '';
  const to = params.get('to') || '';
  const [search, setSearch] = useState(params.get('search') || '');

  const setParam = (k, v) => {
    const next = new URLSearchParams(params);
    if (v) next.set(k, v);
    else next.delete(k);
    if (k !== 'page') next.delete('page');
    setParams(next, { replace: true });
  };

  useEffect(() => {
    const t = setTimeout(() => {
      if ((params.get('search') || '') !== search.trim()) setParam('search', search.trim());
    }, 350);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search]);

  const list = useApi(
    (opts) =>
      approvalsApi.history(
        {
          page,
          limit: 20,
          action: action || undefined,
          mine: mine ? 'true' : undefined,
          search: params.get('search') || undefined,
          from: from || undefined,
          to: to || undefined,
        },
        opts,
      ),
    [params.toString()],
  );
  useLiveEvent(['announcement:submitted', 'announcement:approved', 'announcement:rejected'], () => page === 1 && list.reload());

  return (
    <div className="space-y-4">
      <Link to="/approvals" className="inline-flex items-center gap-1 text-sm font-medium text-navy-700 hover:underline">
        <ArrowLeft className="h-4 w-4" aria-hidden /> Approvals dashboard
      </Link>
      <div>
        <h1 className="text-xl font-bold text-slate-900 sm:text-2xl">Approval history</h1>
        <p className="flex items-center gap-1 text-sm text-slate-500">
          <Lock className="h-3.5 w-3.5" aria-hidden /> Permanent record. Entries cannot be edited or deleted.
        </p>
      </div>

      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-[1fr_auto_auto_auto]">
        <label className="relative">
          <span className="sr-only">Search by title</span>
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden />
          <TextInput type="search" placeholder="Search announcement title" value={search} onChange={(e) => setSearch(e.target.value)} className="pl-9" />
        </label>
        <SelectInput aria-label="Action" value={action} onChange={(e) => setParam('action', e.target.value)}>
          <option value="">All actions</option>
          {APPROVAL_ACTIONS.map((a) => (
            <option key={a.value} value={a.value}>{a.label}</option>
          ))}
        </SelectInput>
        <TextInput type="date" aria-label="From date" value={from} max={to || undefined} onChange={(e) => setParam('from', e.target.value)} />
        <TextInput type="date" aria-label="To date" value={to} min={from || undefined} onChange={(e) => setParam('to', e.target.value)} />
      </div>
      <label className="inline-flex items-center gap-2 text-sm text-slate-700">
        <input type="checkbox" className="h-4 w-4 rounded border-slate-300" checked={mine} onChange={(e) => setParam('mine', e.target.checked ? 'true' : '')} />
        Only my actions
      </label>

      {list.loading && <LoadingState label="Loading history…" />}
      {list.error && <ErrorState error={list.error} onRetry={list.reload} />}
      {list.data?.length === 0 && <EmptyState icon={History} title="No matching entries" />}

      {list.data?.length > 0 && (
        <>
          {/* Table on desktop */}
          <div className="hidden overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-slate-200/70 md:block">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-4 py-3">When</th>
                  <th className="px-4 py-3">Announcement</th>
                  <th className="px-4 py-3">Action</th>
                  <th className="px-4 py-3">Submitted by</th>
                  <th className="px-4 py-3">Reviewed by</th>
                  <th className="px-4 py-3">Status change</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {list.data.map((e) => {
                  const m = approvalActionMeta(e.action);
                  return (
                    <tr key={e._id} className="align-top">
                      <td className="whitespace-nowrap px-4 py-3 text-slate-500">{formatCollege(e.at)}</td>
                      <td className="max-w-xs px-4 py-3">
                        <Link to={`/announcements/${e.announcementId}`} className="font-medium text-navy-700 hover:underline">{e.announcementTitle}</Link>
                        {e.reason && <p className="text-xs text-red-700">Reason: {e.reason}</p>}
                        {e.comment && <p className="text-xs text-slate-500">Comment: {e.comment}</p>}
                      </td>
                      <td className="px-4 py-3"><span className={`rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${m.cls}`}>{m.label}</span></td>
                      <td className="px-4 py-3 text-slate-700">{e.submittedBy?.name || '—'}</td>
                      <td className="px-4 py-3 text-slate-700">
                        {e.reviewedBy?.name}
                        <span className="block text-xs text-slate-400">{roleLabel(e.reviewedBy?.role)}</span>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-xs text-slate-600">
                        {e.fromStatus} → {e.toStatus}
                        {e.currentStatus && <span className="mt-1 block"><AnnouncementStatusBadge status={e.currentStatus} /></span>}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Cards on phones */}
          <ul className="space-y-2 md:hidden">
            {list.data.map((e) => {
              const m = approvalActionMeta(e.action);
              return (
                <li key={e._id} className="rounded-2xl bg-white p-4 text-sm shadow-sm ring-1 ring-slate-200/70">
                  <div className="flex items-center justify-between gap-2">
                    <span className={`rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${m.cls}`}>{m.label}</span>
                    <span className="text-xs text-slate-400">{formatCollege(e.at)}</span>
                  </div>
                  <Link to={`/announcements/${e.announcementId}`} className="mt-1.5 block font-medium text-navy-700">{e.announcementTitle}</Link>
                  <p className="text-xs text-slate-500">
                    By {e.submittedBy?.name || '—'} · reviewed by {e.reviewedBy?.name} · {e.fromStatus} → {e.toStatus}
                  </p>
                  {e.reason && <p className="mt-1 text-xs text-red-700">Reason: {e.reason}</p>}
                </li>
              );
            })}
          </ul>
        </>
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

### `frontend/src/pages/NotificationsPage.jsx`

**Purpose:** NEW. Notification Center.

```jsx
import { Bell, BellOff, CheckCheck, CheckCircle2, Clock, Megaphone, XCircle } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { notificationsApi } from '../api/endpoints.js';
import { Button } from '../components/ui/Form.jsx';
import { EmptyState, ErrorState, LoadingState } from '../components/ui/States.jsx';
import { useToast } from '../components/ui/ToastContext.js';
import { useApi } from '../hooks/useApi.js';
import { useLiveEvent, useRealtime } from '../realtime/RealtimeContext.js';
import { formatCollege } from '../utils/datetime.js';
import { timeAgo } from '../utils/format.js';

const ICONS = {
  announcement_submitted: { icon: Clock, cls: 'bg-amber-50 text-amber-700' },
  announcement_approved: { icon: CheckCircle2, cls: 'bg-emerald-50 text-emerald-700' },
  announcement_ready_to_publish: { icon: Megaphone, cls: 'bg-sky-50 text-sky-700' },
  announcement_rejected: { icon: XCircle, cls: 'bg-red-50 text-red-700' },
};

/** Notification center: full history, unread filter, mark read. Updates live. */
export default function NotificationsPage() {
  const toast = useToast();
  const { setUnreadCount, connected } = useRealtime();
  const [params, setParams] = useSearchParams();
  const unreadOnly = params.get('unread') === 'true';
  const page = Number(params.get('page')) || 1;
  const [busy, setBusy] = useState(false);

  const list = useApi(
    (opts) => notificationsApi.list({ page, limit: 20, unread: unreadOnly ? 'true' : undefined }, opts),
    [page, unreadOnly],
  );
  useLiveEvent('notification:new', () => page === 1 && list.reload());

  // Keep the header bell in sync with the server's count.
  const serverUnread = list.meta?.unreadCount;
  useEffect(() => {
    if (serverUnread !== undefined) setUnreadCount(serverUnread);
  }, [serverUnread, setUnreadCount]);

  const open = async (n) => {
    if (n.isRead) return;
    try {
      await notificationsApi.markRead(n._id);
      list.reload();
    } catch {
      // non-critical
    }
  };

  const readAll = async () => {
    setBusy(true);
    try {
      const { data } = await notificationsApi.markAllRead();
      toast.success(data.updated ? `Marked ${data.updated} as read.` : 'Nothing unread.');
      setUnreadCount(0);
      list.reload();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };

  const setParam = (k, v) => {
    const next = new URLSearchParams(params);
    if (v) next.set(k, v);
    else next.delete(k);
    if (k !== 'page') next.delete('page');
    setParams(next, { replace: true });
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900 sm:text-2xl">Notifications</h1>
          <p className="text-sm text-slate-500">
            {list.meta ? `${list.meta.unreadCount} unread` : ' '} · {connected ? 'live' : 'reconnecting…'}
          </p>
        </div>
        <Button variant="secondary" loading={busy} onClick={readAll} disabled={!list.meta?.unreadCount}>
          <CheckCheck className="h-4 w-4" aria-hidden /> Mark all as read
        </Button>
      </div>

      <div className="flex gap-1 rounded-lg bg-white p-1 ring-1 ring-slate-200" role="tablist">
        {[
          ['', 'All'],
          ['true', 'Unread'],
        ].map(([v, label]) => (
          <button
            key={label}
            type="button"
            role="tab"
            aria-selected={(v === 'true') === unreadOnly}
            onClick={() => setParam('unread', v)}
            className={`flex-1 rounded-md px-3 py-1.5 text-sm font-medium ${(v === 'true') === unreadOnly ? 'bg-navy-900 text-white' : 'text-slate-600 hover:bg-slate-100'}`}
          >
            {label}
          </button>
        ))}
      </div>

      {list.loading && <LoadingState label="Loading notifications…" />}
      {list.error && <ErrorState error={list.error} onRetry={list.reload} />}
      {list.data?.length === 0 && (
        <EmptyState icon={unreadOnly ? BellOff : Bell} title={unreadOnly ? 'No unread notifications' : 'No notifications yet'} description="Approvals, rejections and new submissions show up here." />
      )}

      {list.data?.length > 0 && (
        <ul className="divide-y divide-slate-100 overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-slate-200/70">
          {list.data.map((n) => {
            const meta = ICONS[n.type] || { icon: Bell, cls: 'bg-slate-100 text-slate-600' };
            const Icon = meta.icon;
            const body = (
              <div className={`flex items-start gap-3 p-4 ${n.isRead ? '' : 'bg-navy-50/50'}`}>
                <span className={`rounded-full p-2 ${meta.cls}`}><Icon className="h-4 w-4" aria-hidden /></span>
                <div className="min-w-0 flex-1">
                  <p className={`text-sm ${n.isRead ? 'text-slate-700' : 'font-semibold text-slate-900'}`}>{n.title}</p>
                  {n.message && <p className="text-sm text-slate-600">{n.message}</p>}
                  <p className="mt-0.5 text-xs text-slate-400" title={formatCollege(n.createdAt)}>{timeAgo(n.createdAt)}</p>
                </div>
                {!n.isRead && <span className="mt-2 h-2 w-2 shrink-0 rounded-full bg-navy-600" aria-label="Unread" />}
              </div>
            );
            return (
              <li key={n._id}>
                {n.link ? (
                  <Link to={n.link} onClick={() => open(n)} className="block hover:bg-slate-50">{body}</Link>
                ) : (
                  <button type="button" onClick={() => open(n)} className="block w-full text-left hover:bg-slate-50">{body}</button>
                )}
              </li>
            );
          })}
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

**Purpose:** UPDATED. Review button, live refresh, approval note.

```jsx
import { ArrowLeft, ClipboardCheck, Clock, Pencil, Send, ShieldCheck, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { announcementsApi } from '../../api/endpoints.js';
import { roleLabel } from '../../auth/permissions.js';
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

### `frontend/src/pages/UsersPage.jsx`

**Purpose:** UPDATED. Approval authorisation toggle for Super Admins.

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
  const blank = { name: '', email: '', role: 'staff', phone: '', password: '', isActive: true, canApproveAnnouncements: false };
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
          if (form.role === 'super_admin') body.canApproveAnnouncements = Boolean(form.canApproveAnnouncements);
          else if (initial.canApproveAnnouncements && initial.role === 'super_admin') body.canApproveAnnouncements = false;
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
        {mode === 'edit' && !isSelf && form.role === 'super_admin' && (
          <label className="flex items-start gap-2 rounded-lg bg-amber-50 p-3 text-sm text-amber-900 ring-1 ring-amber-200">
            <input type="checkbox" checked={Boolean(form.canApproveAnnouncements)} onChange={set('canApproveAnnouncements')} className="mt-0.5 h-4 w-4 rounded border-slate-300" />
            <span>
              Authorise this Super Admin to approve announcements and emergency alerts.
              <span className="block text-xs text-amber-800">The Principal can always approve. Super Admins need this explicit permission, granted by another Super Admin.</span>
            </span>
          </label>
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
                      {u.role === 'super_admin' && u.canApproveAnnouncements && <StatusBadge status="simulated" label="Can approve" />}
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

---

## Verification and docs

### `verify-phase4.ps1`

**Purpose:** NEW. PowerShell end-to-end check (calls verify-realtime.js).

```powershell
# Phase 4 end-to-end check: approval workflow, authorization rules, history, notifications
# and live Socket.IO events against the RUNNING backend.
# Prerequisites: MongoDB running; `npm run migrate:phase4`; `npm run seed`; `npm run seed:demo-users`
# (re-run it to add approver.admin@college.local); backend `npm run dev`.
# Run from the project root:
#   powershell -ExecutionPolicy Bypass -File .\verify-phase4.ps1

param([string]$Api = 'http://localhost:5000/api', [string]$AdminEmail = 'admin@college.local')

$failures = 0
function Pass($m) { Write-Host "  [PASS] $m" -ForegroundColor Green }
function Fail($m) { Write-Host "  [FAIL] $m" -ForegroundColor Red; $script:failures++ }
function Check($label, [bool]$cond, $detail = '') { if ($cond) { Pass $label } else { Fail "$label $detail" } }
function Expect($label, $res, [int]$status, [string]$code = $null) {
    $actual = if ($res.Body -and $res.Body.error) { $res.Body.error.code } else { '' }
    if ($res.Status -eq $status -and (-not $code -or $actual -eq $code)) { Pass "$label -> $status $actual" }
    else {
        $msg = if ($res.Body -and $res.Body.error) { $res.Body.error.message } else { '' }
        Fail "$label -> expected $status $code, got $($res.Status) $actual $msg"
    }
}
function Call([string]$Method, [string]$Path, $Body = $null, [string]$Token = $null) {
    $headers = @{ 'X-Requested-With' = 'XMLHttpRequest' }
    if ($Token) { $headers['Authorization'] = "Bearer $Token" }
    $params = @{ Method = $Method; Uri = "$Api$Path"; Headers = $headers; UseBasicParsing = $true; ContentType = 'application/json; charset=utf-8' }
    if ($null -ne $Body) { $params['Body'] = [Text.Encoding]::UTF8.GetBytes(($Body | ConvertTo-Json -Depth 6 -Compress)) }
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
function IstIn([double]$hours) { ([DateTime]::UtcNow.AddHours($hours + 5.5)).ToString('yyyy-MM-ddTHH:mm') }

Write-Host "`n0. Sign in" -ForegroundColor Cyan
$h = Call GET '/health'
if ($h.Status -ne 200 -or $h.Body.data.database -ne 'connected') { Fail 'Backend/DB not ready'; exit 1 }
$demoPw = Read-Secret 'SEED_DEMO_PASSWORD'
$adminPw = Read-Secret "Password for $AdminEmail (Super Admin WITHOUT approval rights)"
$tok = @{}
$accounts = @{ staff = 'staff@college.local'; principal = 'principal@college.local'; operator = 'operator@college.local'; viewer = 'viewer@college.local'; approver = 'approver.admin@college.local' }
foreach ($k in $accounts.Keys) {
    $r = Call POST '/auth/login' @{ email = $accounts[$k]; password = $demoPw }
    if ($r.Status -eq 200) { $tok[$k] = $r.Body.data.accessToken; Pass "$k signed in" } else { Fail "$k login failed ($($r.Status)) - run 'npm run seed:demo-users'"; exit 1 }
}
$r = Call POST '/auth/login' @{ email = $AdminEmail; password = $adminPw }
if ($r.Status -eq 200) { $tok['admin'] = $r.Body.data.accessToken; Pass 'admin signed in' } else { Fail 'admin login failed'; exit 1 }

$scr = (Call GET '/screens?assignable=true&limit=50' $null $tok['staff']).Body.data
$cse = ($scr | Where-Object code -eq 'CSE-DEPT')._id
$stamp = Get-Date -Format 'HHmmss'
function NewPending($token, [string]$name, $extra = @{}) {
    $b = @{ title = "[verify-phase4 $stamp] $name"; content = @{ text = "Phase 4 check: $name" }; category = 'examination'; targetScreens = @($cse); startAt = (IstIn 1); endAt = (IstIn 72) }
    foreach ($k in $extra.Keys) { $b[$k] = $extra[$k] }
    $c = Call POST '/announcements' $b $token
    if ($c.Status -ne 201) { Fail "create $name -> $($c.Status) $($c.Body.error.code)"; return $null }
    $s = Call POST "/announcements/$($c.Body.data._id)/submit" $null $token
    if ($s.Status -ne 200) { Fail "submit $name -> $($s.Status) $($s.Body.error.code)"; return $null }
    return $c.Body.data._id
}

Write-Host "`n1. Unauthorized users cannot access approval endpoints" -ForegroundColor Cyan
$A = NewPending $tok['staff'] 'approve-me'
Expect 'No token -> pending' (Call GET '/approvals/pending') 401
foreach ($who in 'staff', 'operator', 'viewer', 'admin') {
    Expect "$who -> pending list" (Call GET '/approvals/pending' $null $tok[$who]) 403
    Expect "$who -> approve" (Call POST "/approvals/$A/approve" @{} $tok[$who]) 403
}

Write-Host "`n2. Principal reviews and approves" -ForegroundColor Cyan
$q = Call GET '/approvals/pending?limit=50' $null $tok['principal']
Check 'Pending queue contains the submission' (@($q.Body.data | Where-Object _id -eq $A).Count -eq 1)
$rv = Call GET "/approvals/$A" $null $tok['principal']
Expect 'Review detail' $rv 200
Check 'Review shows screens and schedule' (($rv.Body.data.announcement.targetScreens.Count -ge 1) -and $rv.Body.data.announcement.startAt -and $rv.Body.data.announcement.endAt)
Check 'Principal may approve' ($rv.Body.data.announcement.actions.canApprove -eq $true)
Expect 'Staff approves own announcement' (Call POST "/approvals/$A/approve" @{} $tok['staff']) 403
$ap = Call POST "/approvals/$A/approve" @{ comment = 'Approved by verify script' } $tok['principal']
Expect 'Principal approves' $ap 200
Check 'Status is approved' ($ap.Body.data.announcement.status -eq 'approved')
Expect 'Second approval refused' (Call POST "/approvals/$A/approve" @{} $tok['principal']) 409 'NOT_PENDING'

Write-Host "`n3. Principal rejects" -ForegroundColor Cyan
$B = NewPending $tok['staff'] 'reject-me'
Expect 'Reject without reason' (Call POST "/approvals/$B/reject" @{} $tok['principal']) 400 'VALIDATION_ERROR'
$rj = Call POST "/approvals/$B/reject" @{ reason = 'Please add the exam hall numbers' } $tok['principal']
Expect 'Principal rejects with reason' $rj 200
Check 'Status is rejected' ($rj.Body.data.announcement.status -eq 'rejected')

Write-Host "`n4. Publishing rules (endpoint in Phase 5; rule enforced now)" -ForegroundColor Cyan
$ga = Call GET "/announcements/$A" $null $tok['approver']
$gb = Call GET "/announcements/$B" $null $tok['approver']
Check 'Approved announcement is publishable' ($ga.Body.data.actions.canPublish -eq $true)
Check 'Rejected announcement is NOT publishable' ($gb.Body.data.actions.canPublish -eq $false)
Expect 'Operator cannot even see rejected content' (Call GET "/announcements/$B" $null $tok['operator']) 404
Expect 'Operator can see approved content' (Call GET "/announcements/$A" $null $tok['operator']) 200

Write-Host "`n5. Self-approval and Super Admin authorisation" -ForegroundColor Cyan
$C = NewPending $tok['approver'] 'admin-own'
Expect 'Authorised admin approves own' (Call POST "/approvals/$C/approve" @{} $tok['approver']) 403 'SELF_APPROVAL_FORBIDDEN'
Expect 'Principal approves it instead' (Call POST "/approvals/$C/approve" @{} $tok['principal']) 200
$D = NewPending $tok['staff'] 'by-approver-admin'
Expect 'Authorised admin approves staff item' (Call POST "/approvals/$D/approve" @{} $tok['approver']) 200

Write-Host "`n6. Approval history" -ForegroundColor Cyan
$hist = (Call GET "/approvals/history?search=verify-phase4%20$stamp&limit=50" $null $tok['principal']).Body.data
$ea = $hist | Where-Object { $_.announcementId -eq $A -and $_.action -eq 'approved' }
$eb = $hist | Where-Object { $_.announcementId -eq $B -and $_.action -eq 'rejected' }
Check 'Approval recorded (reviewer, author, status change)' ($ea -and $ea.reviewedBy.name -and $ea.submittedBy.name -and $ea.fromStatus -eq 'pending' -and $ea.toStatus -eq 'approved')
Check 'Rejection recorded with reason' ($eb -and $eb.reason -eq 'Please add the exam hall numbers')
Expect 'History cannot be deleted' (Call DELETE '/approvals/history' $null $tok['principal']) 404

Write-Host "`n7. Notifications" -ForegroundColor Cyan
$sn = (Call GET '/notifications?limit=50' $null $tok['staff']).Body.data
Check 'Staff notified of approval' (@($sn | Where-Object { $_.entityId -eq $A -and $_.type -eq 'announcement_approved' }).Count -ge 1)
Check 'Staff notified of rejection' (@($sn | Where-Object { $_.entityId -eq $B -and $_.type -eq 'announcement_rejected' }).Count -ge 1)
$pn = (Call GET '/notifications?limit=50' $null $tok['principal']).Body.data
Check 'Principal notified of new submission' (@($pn | Where-Object { $_.entityId -eq $A -and $_.type -eq 'announcement_submitted' }).Count -ge 1)
$on = (Call GET '/notifications?limit=50' $null $tok['operator']).Body.data
Check 'Operator told it is ready to publish' (@($on | Where-Object { $_.entityId -eq $A -and $_.type -eq 'announcement_ready_to_publish' }).Count -ge 1)
Expect 'Mark all read' (Call POST '/notifications/read-all' $null $tok['staff']) 200
Check 'Unread count is 0' ((Call GET '/notifications/unread-count' $null $tok['staff']).Body.data.unread -eq 0)

Write-Host "`n8. Live notifications (Socket.IO)" -ForegroundColor Cyan
$env:DEMO_PASSWORD = $demoPw
$env:API_URL = $Api
Push-Location backend
node scripts/verify-realtime.js
if ($LASTEXITCODE -ne 0) { $failures++ }
Pop-Location
Remove-Item Env:DEMO_PASSWORD

Write-Host ''
if ($failures -eq 0) { Write-Host 'ALL PHASE 4 CHECKS PASSED' -ForegroundColor Green; exit 0 }
Write-Host "$failures CHECK(S) FAILED" -ForegroundColor Red; exit 1
```

### `docs/PHASE4.md`

**Purpose:** NEW. Rules, changes, install, schema changes, testing, expected results and expected UI.

````markdown
# Phase 4: Principal Approval Workflow

Phase 4 adds the Principal's review workflow on top of Phases 1–3:
- a Principal dashboard and pending queue
- a full review page with LED preview, screens and schedule
- approve and reject with recorded reasons
- an append-only approval history
- a notification center
- live updates over **Socket.IO**

All Phase 1–3 features are unchanged.

## 1. Authorization rules and where they are enforced

| Rule | Enforced in |
|---|---|
| Only the Principal and **explicitly authorised** Super Admins can approve | `permissions.hasUserPermission` (used by `requirePermission` on every `/api/approvals` route) and `announcementPolicy.approvalDenial` |
| Staff can't approve, including their own announcements | Same as above. Staff lack `announcements:approve`, and the four-eyes rule blocks self-approval for everyone |
| A Principal may authorise their **own emergency** alert | `approvalDenial` (exception, logged as `emergency_authorized`) |
| Staff only see and edit their own drafts | Phase 3 `announcementPolicy.canView` / `changeDenial` (unchanged, still tested) |
| Operators publish **only approved** announcements; **rejected can't be published** | `announcementPolicy.publishDenial` (feeds `actions.canPublish`, and the Phase 5 endpoint will use it) **and** an `Announcement` model rule: approved, scheduled or published requires `approvedAt` + `approvedBy` |
| Every approval and rejection is recorded | `ApprovalLog` entry, `AuditLog` entry, and notifications on every decision |
| Audit history can't be modified | `appendOnly` plugin on `ApprovalLog`/`AuditLog` (updates, deletes and re-saves throw), and no PUT/DELETE routes exist |
| Checks happen on the backend | All of the above run server-side. The UI only mirrors the server's `actions` flags |

## 2. What changed

### Backend: new files
| File | Purpose |
|---|---|
| `src/services/approvalService.js` | Pending queue, dashboard summary, review detail, history, approve, reject. Double-approval protection, logs, audit and notifications |
| `src/controllers/approvalController.js` | Thin HTTP handlers |
| `src/routes/approvalRoutes.js` | `/api/approvals/*`, approvers only |
| `src/routes/notificationRoutes.js` | `/api/notifications/*`, own notifications only |
| `src/services/notificationService.js` | Store and push notifications; approver and operator recipient lists; notification center queries |
| `src/socket/index.js` | Authenticated Socket.IO server; user and role rooms; emit helpers |
| `src/validation/approvalSchemas.js` | Approve, reject, queue, history and notification query schemas |
| `scripts/migrate-phase4.js` | Database migration |
| `scripts/verify-realtime.js` | Live-event check against the running server (used by `verify-phase4.ps1`) |
| `tests/approvals.test.js`, `tests/realtime.test.js` | Integration tests (REST and real Socket.IO) |

### Backend: updated files
- `models/ApprovalLog.js`: `submittedBy`, `reviewedBy` alias, `announcementTitle`, `comment`; a rejection requires a reason; new indexes.
- `models/Announcement.js`: `approvalComment`; approved-before-publish rule.
- `models/User.js`: `canApproveAnnouncements`.
- `config/permissions.js`: `hasUserPermission`, `effectivePermissionsFor`.
- `middleware/roleMiddleware.js`: per-user permission checks.
- `middleware/authMiddleware.js`: loads the approval flag.
- `services/announcementPolicy.js`: `approvalDenial`, `publishDenial`, `canUserApprove`; the `actions` list gains `canReject`.
- `services/announcementService.js`: submission notifies approvers live; logs `submittedBy`/title; correct `resubmitted` detection.
- `controllers/userController.js` and `validation/authSchemas.js`: granting approval rights.
- `utils/serializeUser.js`: effective permissions.
- `config/constants.js`: notification type `announcement_ready_to_publish`.
- `routes/index.js`, `server.js` (Socket.IO), `scripts/seedDemoUsers.js` (`approver.admin@college.local`), `package.json` (`socket.io-client` dev dependency, `migrate:phase4`).
- Tests: `announcementPolicy`, `announcements`, `api.integration` and `rbac` updated for the new rules.

### Frontend: new files
- Pages:
  - `src/pages/approvals/ApprovalDashboardPage.jsx` (Principal Dashboard)
  - `PendingApprovalsPage.jsx`
  - `AnnouncementReviewPage.jsx`
  - `ApprovalHistoryPage.jsx`
  - `src/pages/NotificationsPage.jsx` (Notification Center)
- Realtime: `src/realtime/RealtimeContext.js`, `src/realtime/RealtimeProvider.jsx`.

### Frontend: updated files
- `App.jsx`: routes.
- `main.jsx`: `RealtimeProvider`.
- `api/endpoints.js`: `approvalsApi`, `notificationsApi`.
- `components/layout/AppLayout.jsx`: Approvals nav and a notification bell with an unread badge.
- `components/ui/Form.jsx`: `success` button.
- `pages/announcements/AnnouncementDetailsPage.jsx`: Review button, live refresh, approval note.
- `pages/UsersPage.jsx`: approval authorisation toggle.
- `utils/announcementMeta.js`, `.env.example` (`VITE_SOCKET_URL`).

## 3. Installation (Windows PowerShell)

```powershell
cd $HOME\Projects\smart-campus-led\backend
npm install                      # adds socket.io-client (dev, for tests and the realtime check)
npm run migrate:phase4           # database changes (safe to re-run)
npm run seed:demo-users          # adds approver.admin@college.local (others are skipped if present)
npm test
npm run dev

# second terminal
cd $HOME\Projects\smart-campus-led\frontend
npm install
npm run dev

# third terminal, project root
powershell -ExecutionPolicy Bypass -File .\verify-phase4.ps1
```

If the frontend and backend are on different domains in production, set `VITE_SOCKET_URL` (or `VITE_API_URL`) and include the frontend origin in the backend's `CORS_ORIGINS`.

## 4. MongoDB schema changes

| Collection | Change |
|---|---|
| `users` | **New** `canApproveAnnouncements: Boolean` (default `false`). Only meaningful for Super Admins. |
| `announcements` | **New** `approvalComment`. **New rule:** `status` approved, scheduled or published requires `approvedAt` and `approvedBy`. Phase 4 fills these already-existing fields: `approvedBy/At`, `rejectedBy/At`, `rejectionReason`, `emergencyAuthorizedBy/At`. |
| `approvallogs` | **New** `submittedBy` (author), `announcementTitle` (snapshot), `comment`. `actor` is exposed as **`reviewedBy`**. A `rejected` entry must have a `reason`. **New indexes** on `{action, createdAt}` and `{submittedBy, createdAt}`. Append-only, as before. |
| `notifications` | **New type** `announcement_ready_to_publish`. Used now for submitted, approved, rejected and ready-to-publish. |
| `auditlogs` | **New actions:** `announcement.approve`, `announcement.reject`, `announcement.emergency_authorize`, `user.approval_authorisation`. |

`npm run migrate:phase4` sets the new defaults and builds the indexes. It also **reports** (but doesn't change) any announcement that is approved, scheduled or published without a recorded approval. Existing approval log entries are never modified.

## 5. Testing

```powershell
cd backend
npm test
```

| Your requirement | Where it's tested |
|---|---|
| Principal approves an announcement | `approvals.test.js`: status, reviewer, sanitised comment, complete log entry, notifications to author and operators, audit, double approval → 409 |
| Principal rejects an announcement | `approvals.test.js`: reason required (missing, too short, tags only), log with reason, author notified, fix → resubmit → "resubmitted" |
| Staff attempts approval | `approvals.test.js` (403 on all 6 endpoints, item stays pending, audited); `announcementPolicy.test.js` |
| Staff attempts to approve own announcement | `approvals.test.js`; `announcementPolicy.test.js` (staff own → 403; four-eyes rule for authorised admins and the Principal; emergency exception) |
| Operator attempts to publish rejected content | `announcementPolicy.test.js` (`publishDenial` → 409 `REJECTED_NOT_PUBLISHABLE`; drafts, pending, unapproved and expired content refused); `approvals.test.js` (model refuses to save rejected → published) |
| Approval history records actions | `approvals.test.js`: history fields, filters, cannot update, delete, findOneAndUpdate or re-save, no API to modify |
| Real-time notifications work | `realtime.test.js`: **real Socket.IO server and clients**. Token required; submit → Principal live notification; approve → author and operator live events; reject → author with reason; another staff member doesn't receive them |
| Unauthorized users can't access approval endpoints | `approvals.test.js`: no token → 401; staff, operator, viewer and unauthorised Super Admin → 403 on all 6 |

### Expected result

```
# tests 286
# suites 52
# pass 286
# fail 0
```

Those totals are counted from the 12 test files, including generated cases.

### What I ran, and what I fixed

My workspace has no MongoDB and can't install npm packages, so the 209 database and Socket.IO tests need your machine. What I could run:
- **77 of 77 database-free tests pass**: announcement policy (51), permissions (11), schedule (7), utilities (8). They include every Phase 4 approval and publish rule.
- **Planted-bug check**: I broke six approval rules one at a time in a throwaway copy of the code, and the tests caught every one:
  - self-approval allowed
  - Super Admin approving without authorisation
  - non-pending items reviewable
  - rejected content publishable
  - expired content approvable
  - Principal blocked from authorising their own emergency
- **Frontend**: all modules compile and bundle.
- **Bugs found and fixed during this phase**:
  - Resubmitting a rejected announcement after editing it was logged as "submitted" instead of "resubmitted".
  - Submission log entries lacked the author and title.
  - The notifications page updated the bell count during render.
  - The approve button had conflicting colour classes.

### End-to-end against your running backend

`verify-phase4.ps1` checks unauthorized access, review, approve, reject, publish eligibility, self-approval, Super Admin authorisation, history and notifications. It then runs `backend/scripts/verify-realtime.js`, which opens real Socket.IO connections as staff and Principal and confirms the live submitted, approved and rejected events. It ends with `ALL PHASE 4 CHECKS PASSED`.

## 6. Expected UI

**Principal Dashboard** (`/approvals`, in the sidebar and in the phone bottom bar for approvers)
- Header with a green "Live updates on" dot, plus **History** and **Review queue** buttons.
- A red banner when emergency alerts are waiting ("2 emergency alerts awaiting authorisation").
- Five stat cards: Pending, High priority, Emergency, Approved (with today's count), Rejected (with today's count).
- Four panels:
  - Emergency alerts awaiting authorisation
  - High-priority announcements
  - Recently submitted
  - Your recent decisions (green/red action pills and current status)

It refreshes by itself when anything is submitted or decided.

**Pending Approvals** (`/approvals/pending`)
- Search, category, and sort (oldest first / priority / newest / starts soonest), plus an "Emergency alerts only" checkbox.
- Cards show badges, the message, author with "submitted 5 min ago", schedule in IST, and target screens. Emergency cards have a red border and a "Needs authorisation" badge.
- A note appears on items you can't review, for example your own.

**Announcement Review** (`/approvals/:id`)
- The large LED preview on the actual screen sizes, the full message, and the author's notes.
- Selected screens with building, location, resolution and a demo flag.
- Schedule card: start, end, how long it runs, seconds per rotation, timezone.
- The approval history timeline.
- **Desktop:** a Decision card with **Approve** (green) and **Reject** (red).
- **Phone:** a sticky bottom bar with both buttons.
- Approve opens a confirmation dialog summarising the screens and schedule, with an optional comment. Reject opens a dialog that requires a reason and offers quick-reason chips (wrong date, unclear message, wrong screens…).
- If you can't decide (for example it's your own), the panel explains why instead of showing buttons.

**Approval History** (`/approvals/history`)
- Marked "Permanent record. Entries cannot be edited or deleted."
- Filters: title search, action, from/to dates, "Only my actions".
- A table on desktop (When, Announcement + reason/comment, Action, Submitted by, Reviewed by, Status change + current status) and cards on phones.

**Notification Center** (`/notifications`, bell icon with a red unread badge in the header)
- All/Unread tabs and "Mark all as read".
- Coloured icons per type: submitted (amber clock), approved (green check), ready to publish (blue megaphone), rejected (red X). Unread items are bold with a navy dot.
- Clicking opens the announcement and marks it read. A toast pops up the moment a new notification arrives.

**Staff experience:** when the Principal decides, a toast appears, the bell count rises, and an open announcement page refreshes on its own. A rejected item shows the reason with an Edit button; after fixing and submitting, the history shows "Resubmitted".

**Users page (Super Admin):** editing another Super Admin shows an amber "Authorise this Super Admin to approve announcements" checkbox. Authorised admins show a "Can approve" badge.

## 7. Phase 4 checklist

- [ ] `npm install` and `npm run migrate:phase4` succeed
- [ ] `npm run seed:demo-users` adds `approver.admin@college.local`
- [ ] `npm test` → 286 passed, 0 failed
- [ ] `verify-phase4.ps1` → `ALL PHASE 4 CHECKS PASSED` (including `ALL REALTIME CHECKS PASSED`)
- [ ] UI: staff submits in one browser; the Principal's bell and dashboard update instantly in another
- [ ] UI: Principal rejects with a reason → staff sees a toast and the reason, edits, and resubmits
- [ ] UI: works on a phone (sticky Approve/Reject bar, bottom navigation)
- [ ] Phases 1–3 still work

**Next: Phase 5, publishing and the live simulated LED receiver.** Waiting for your confirmation.
````

### `docs/API.md`

**Purpose:** UPDATED. Approvals, notifications, realtime events and the publishing rule.

````markdown
# API Reference (Phases 1–4)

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

## Publishing rule (Phase 4 rule; endpoint in Phase 5)

`announcementPolicy.publishDenial` is already used to compute `actions.canPublish`, and the Phase 5 publish endpoint will use it too.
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
````
