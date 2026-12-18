# Smart Campus LED Platform — Phase 3 Source Code

Every file that is **new or changed** in Phase 3, with its exact path, its purpose and its complete source. Files not listed are unchanged from Phases 1–2 (see PHASE1_SOURCE_CODE.md and PHASE2_SOURCE_CODE.md).

---

## Backend — configuration and model

### `backend/package.json`

**Purpose:** UPDATED. Version 0.3.0; adds the migrate:phase3 script. No new dependencies.

```json
{
  "name": "smart-campus-led-backend",
  "version": "0.3.0",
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
    "migrate:phase3": "node scripts/migrate-phase3.js"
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

### `backend/src/config/constants.js`

**Purpose:** UPDATED. Status `pending` (was pending_approval); EDITABLE, EXPIRABLE and APPROVED_OR_LATER status lists; TEXT_CONTENT_TYPES.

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

**Purpose:** UPDATED. New `screens:target_any` permission (Super Admin, Principal) and hasAnyPermission().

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
```

### `backend/src/models/Announcement.js`

**Purpose:** UPDATED. Display window (startAt/endAt in UTC plus timezone), expiredAt, lastEditedBy, end-after-start validation, new indexes.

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
  if (this.status === ANNOUNCEMENT_STATUS.REJECTED && !this.rejectionReason) {
    this.invalidate('rejectionReason', 'A rejection reason is required');
  }
  this.contentHash = computeContentHash(this);
});

announcementSchema.plugin(softDeletePlugin);

export const Announcement = mongoose.models.Announcement || mongoose.model('Announcement', announcementSchema);
```

---

## Backend — validation and middleware

### `backend/src/middleware/validationMiddleware.js`

**Purpose:** NEW. validateBody, validateQuery (Express 5-safe) and a global sanitizeBody that strips $operators.

```javascript
import { ApiError } from '../utils/ApiError.js';
import { stripMongoOperators } from '../utils/sanitize.js';

function toDetails(error) {
  return error.issues.map((i) => ({ field: i.path.join('.') || '(body)', message: i.message }));
}

/**
 * Validate and replace req.body with the parsed result of a zod schema.
 * Schemas are `.strict()`, so unexpected fields (e.g. "role" on a profile update,
 * "status" on an announcement) are rejected instead of silently ignored.
 */
export function validateBody(schema) {
  return (req, _res, next) => {
    const result = schema.safeParse(req.body ?? {});
    if (!result.success) {
      return next(new ApiError(400, 'VALIDATION_ERROR', 'Please correct the highlighted fields', toDetails(result.error)));
    }
    req.body = result.data;
    return next();
  };
}

/**
 * Validate query parameters. Express 5 makes req.query read-only, so the parsed values are
 * stored on req.validatedQuery instead.
 */
export function validateQuery(schema) {
  return (req, _res, next) => {
    const result = schema.safeParse(req.query ?? {});
    if (!result.success) {
      return next(new ApiError(400, 'VALIDATION_ERROR', 'Invalid query parameters', toDetails(result.error)));
    }
    req.validatedQuery = result.data;
    return next();
  };
}

/** Global guard: strip "$operator" and dotted keys from JSON bodies (NoSQL injection). */
export function sanitizeBody(req, _res, next) {
  if (req.body && typeof req.body === 'object') req.body = stripMongoOperators(req.body);
  next();
}
```

### `backend/src/middleware/validate.js`

**Purpose:** UPDATED. Re-exports validateBody so Phase 2 imports keep working.

```javascript
// Kept for Phase 2 imports. New code should import from validationMiddleware.js.
export { validateBody } from './validationMiddleware.js';
```

### `backend/src/middleware/roleMiddleware.js`

**Purpose:** UPDATED. Adds requireAnyPermission().

```javascript
import { hasAllPermissions, hasAnyPermission } from '../config/permissions.js';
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
    if (!hasAnyPermission(req.user.role, permissions)) return next(deny(req, permissions));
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

### `backend/src/validation/announcementSchemas.js`

**Purpose:** NEW. Strict create/update/list/history schemas with sanitising transforms.

```javascript
import { z } from 'zod';
import {
  ANIMATIONS,
  ANNOUNCEMENT_CATEGORIES,
  ANNOUNCEMENT_STATUS_VALUES,
  HEX_COLOR_REGEX,
  PRIORITIES,
  TEXT_CONTENT_TYPES,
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
  contentType: z.enum(TEXT_CONTENT_TYPES, {
    errorMap: () => ({ message: 'Choose scrolling or static text (images and video arrive in a later phase)' }),
  }),
  content: z
    .object({
      text: z
        .string({ required_error: 'Message is required' })
        .transform(sanitizeText)
        .pipe(z.string().min(1, 'Message is required').max(1000, 'Message must be at most 1000 characters')),
    })
    .strict(),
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
    targetScreens: fields.targetScreens.optional().default([]),
    startAt: fields.startAt.optional(),
    endAt: fields.endAt.optional(),
    displaySettings: fields.displaySettings.optional(),
  })
  .strict();

export const updateAnnouncementSchema = z
  .object({
    title: fields.title.optional(),
    description: fields.description.optional(),
    category: fields.category.optional(),
    priority: fields.priority.optional(),
    contentType: fields.contentType.optional(),
    content: fields.content.optional(),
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

### `backend/src/utils/sanitize.js`

**Purpose:** NEW. Strips tags and control characters, escapes regex, strips Mongo operators.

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
  if (input && typeof input === 'object' && !(input instanceof Date)) {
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

### `backend/src/utils/datetime.js`

**Purpose:** NEW. College-timezone date parsing and formatting (DST-safe, rejects impossible times).

```javascript
/**
 * Timezone helpers with no dependencies (uses Intl, built into Node).
 * Announcement start/end times are entered as wall-clock times in the COLLEGE timezone
 * (default Asia/Kolkata) and stored in MongoDB as UTC Date values.
 */

const WALL_RE = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2}))?$/;
const OFFSET_RE = /(Z|[+-]\d{2}:?\d{2})$/i;

function partsInZone(date, timeZone) {
  const fmt = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
  const v = Object.fromEntries(fmt.formatToParts(date).map((p) => [p.type, p.value]));
  return { year: +v.year, month: +v.month, day: +v.day, hour: +v.hour, minute: +v.minute, second: +v.second };
}

/** Offset of `timeZone` from UTC at the given instant, in milliseconds. */
export function zoneOffsetMs(date, timeZone) {
  const p = partsInZone(date, timeZone);
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  return asUtc - Math.floor(date.getTime() / 1000) * 1000;
}

/** Convert a wall-clock time in `timeZone` to a UTC Date. Returns null for impossible times. */
export function zonedWallTimeToUtc({ year, month, day, hour, minute, second = 0 }, timeZone) {
  const guess = Date.UTC(year, month - 1, day, hour, minute, second);
  let utc = guess - zoneOffsetMs(new Date(guess), timeZone);
  const second2 = guess - zoneOffsetMs(new Date(utc), timeZone);
  if (second2 !== utc) utc = second2; // adjust across DST boundaries
  const back = partsInZone(new Date(utc), timeZone);
  // Reject non-existent dates (e.g. 31 February) or times skipped by DST.
  if (back.year !== year || back.month !== month || back.day !== day || back.hour !== hour || back.minute !== minute) {
    return null;
  }
  return new Date(utc);
}

/**
 * Parse an API date input:
 *   "2026-12-10T09:00" / "2026-12-10 09:00:00" → wall clock in `timeZone`
 *   "2026-12-10T03:30:00Z" / "...+05:30"       → exact instant
 * Returns a Date, or null if the value is invalid.
 */
export function parseDateInput(value, timeZone) {
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value;
  if (typeof value !== 'string') return null;
  const s = value.trim();
  if (OFFSET_RE.test(s)) {
    const t = Date.parse(s);
    return Number.isNaN(t) ? null : new Date(t);
  }
  const m = WALL_RE.exec(s);
  if (!m) return null;
  const [, y, mo, d, h, mi, sec] = m.map((x) => (x === undefined ? undefined : Number(x)));
  return zonedWallTimeToUtc({ year: y, month: mo, day: d, hour: h, minute: mi, second: sec || 0 }, timeZone);
}

/** Format a Date as "YYYY-MM-DDTHH:mm" in `timeZone` (for <input type="datetime-local">). */
export function toZonedInputValue(date, timeZone) {
  const p = partsInZone(date, timeZone);
  const pad = (n) => String(n).padStart(2, '0');
  return `${p.year}-${pad(p.month)}-${pad(p.day)}T${pad(p.hour)}:${pad(p.minute)}`;
}
```

### `backend/src/app.js`

**Purpose:** UPDATED. Registers the global sanitizeBody middleware.

```javascript
import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import morgan from 'morgan';
import { env } from './config/env.js';
import { errorHandler, notFound } from './middleware/errorHandler.js';
import { sanitizeBody } from './middleware/validationMiddleware.js';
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
  app.use(sanitizeBody); // strip $operators / dotted keys from every JSON body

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

## Backend — announcement service, controller, routes

### `backend/src/services/announcementPolicy.js`

**Purpose:** NEW. Pure permission rules (no database): visibility, actions, change denial (404/403/409), category and screen rules, submission requirements, animation.

```javascript
/**
 * Pure announcement access rules — no database, no I/O.
 * Kept separate from announcementService.js so every permission decision can be unit-tested
 * in isolation (see tests/announcementPolicy.test.js).
 */
import { ANNOUNCEMENT_STATUS as S, APPROVED_OR_LATER, EDITABLE_STATUSES, ROLES } from '../config/constants.js';
import { PERMISSIONS as P, hasPermission } from '../config/permissions.js';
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
    // Approval and publishing endpoints arrive in Phases 4–5.
    canApprove: ann.status === S.PENDING && hasPermission(user.role, P.ANN_APPROVE),
    canPublish: APPROVED_OR_LATER.includes(ann.status) && hasPermission(user.role, P.ANN_PUBLISH),
  };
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

**Purpose:** NEW. Database layer for announcements built on the policy rules: visibility, actions, ownership, screen assignment, duplicates, create/update/delete/submit, expiry, stats, history.

```javascript
import { ANNOUNCEMENT_STATUS as S, EXPIRABLE_STATUSES, ROLE_VALUES } from '../config/constants.js';
import { env } from '../config/env.js';
import { PERMISSIONS as P, hasPermission } from '../config/permissions.js';
import { Announcement, ApprovalLog, AuditLog, Notification, Screen, User } from '../models/index.js';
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
import { recordAudit } from './auditService.js';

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

const rolesWith = (perm) => ROLE_VALUES.filter((r) => hasPermission(r, perm));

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

async function loadDetailed(id) {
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
  ann.status = S.PENDING;
  ann.submittedAt = new Date();
  ann.rejectedBy = null;
  ann.rejectedAt = null;
  ann.rejectionReason = '';
  ann.lastEditedBy = user.id;
  await ann.save();

  await ApprovalLog.create({
    announcement: ann._id,
    action: fromStatus === S.REJECTED ? 'resubmitted' : 'submitted',
    actor: user.id,
    actorRole: user.role,
    fromStatus,
    toStatus: S.PENDING,
    revision: ann.revision,
  });

  // Tell everyone who can approve (Principal, Super Admin) — except the submitter.
  const approvers = await User.find({ isActive: true, role: { $in: rolesWith(P.ANN_APPROVE) }, _id: { $ne: user.id } })
    .select('_id')
    .lean();
  if (approvers.length) {
    await Notification.insertMany(
      approvers.map((a) => ({
        recipient: a._id,
        type: 'announcement_submitted',
        title: ann.isEmergency ? 'Emergency alert awaiting authorisation' : 'Announcement awaiting approval',
        message: `"${ann.title}" was submitted by ${user.name}`,
        link: `/announcements/${ann._id}`,
        entityType: 'Announcement',
        entityId: ann._id,
      })),
    );
  }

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

### `backend/src/controllers/announcementController.js`

**Purpose:** NEW. Thin HTTP handlers.

```javascript
import * as service from '../services/announcementService.js';
import { created, ok } from '../utils/apiResponse.js';
import { assertObjectId } from '../utils/validators.js';

// Thin HTTP layer: validation happens in middleware, rules live in announcementService.js.

// POST /api/announcements
export async function createAnnouncement(req, res) {
  return created(res, await service.createAnnouncement(req.user, req.body, req));
}

// GET /api/announcements
export async function listAnnouncements(req, res) {
  const { items, meta } = await service.listAnnouncements(req.user, req.validatedQuery);
  return ok(res, items, meta);
}

// GET /api/announcements/stats
export async function getAnnouncementStats(req, res) {
  return ok(res, await service.announcementStats(req.user));
}

// GET /api/announcements/history
export async function getAnnouncementActivity(req, res) {
  const { items, meta } = await service.announcementActivity(req.user, req.validatedQuery);
  return ok(res, items, meta);
}

// GET /api/announcements/:id
export async function getAnnouncement(req, res) {
  assertObjectId(req.params.id);
  return ok(res, await service.getAnnouncement(req.user, req.params.id));
}

// GET /api/announcements/:id/history
export async function getAnnouncementHistory(req, res) {
  assertObjectId(req.params.id);
  return ok(res, await service.announcementHistory(req.user, req.params.id));
}

// PUT /api/announcements/:id
export async function updateAnnouncement(req, res) {
  assertObjectId(req.params.id);
  return ok(res, await service.updateAnnouncement(req.user, req.params.id, req.body, req));
}

// DELETE /api/announcements/:id
export async function deleteAnnouncement(req, res) {
  assertObjectId(req.params.id);
  return ok(res, await service.deleteAnnouncement(req.user, req.params.id, req));
}

// POST /api/announcements/:id/submit
export async function submitAnnouncement(req, res) {
  assertObjectId(req.params.id);
  return ok(res, await service.submitAnnouncement(req.user, req.params.id, req));
}
```

### `backend/src/routes/announcementRoutes.js`

**Purpose:** NEW. /api/announcements routes with authentication, permission and validation layers.

```javascript
import { Router } from 'express';
import { PERMISSIONS as P } from '../config/permissions.js';
import {
  createAnnouncement,
  deleteAnnouncement,
  getAnnouncement,
  getAnnouncementActivity,
  getAnnouncementHistory,
  getAnnouncementStats,
  listAnnouncements,
  submitAnnouncement,
  updateAnnouncement,
} from '../controllers/announcementController.js';
import { authenticate } from '../middleware/authMiddleware.js';
import { requireDb } from '../middleware/requireDb.js';
import { requireAnyPermission, requirePermission } from '../middleware/roleMiddleware.js';
import { validateBody, validateQuery } from '../middleware/validationMiddleware.js';
import {
  createAnnouncementSchema,
  historyQuery,
  listAnnouncementsQuery,
  updateAnnouncementSchema,
} from '../validation/announcementSchemas.js';

/**
 * Layered checks on every route:
 *   1. authenticate            — valid JWT, active user
 *   2. requirePermission       — role may perform this kind of action at all
 *   3. validateBody/Query      — strict, sanitised input
 *   4. announcementService     — visibility, ownership, status and screen-assignment rules
 */
const router = Router();
router.use(requireDb, authenticate);

const canRead = requirePermission(P.ANN_READ_PUBLISHED); // every role has at least this
const canCreate = requireAnyPermission(P.ANN_CREATE, P.EMERGENCY_CREATE);
const canEdit = requireAnyPermission(P.ANN_EDIT_OWN_DRAFT, P.EMERGENCY_CREATE);
const canSubmit = requireAnyPermission(P.ANN_SUBMIT, P.EMERGENCY_CREATE);

router.get('/', canRead, validateQuery(listAnnouncementsQuery), listAnnouncements);
router.get('/stats', canRead, getAnnouncementStats);
router.get('/history', canRead, validateQuery(historyQuery), getAnnouncementActivity);
router.post('/', canCreate, validateBody(createAnnouncementSchema), createAnnouncement);

router.get('/:id', canRead, getAnnouncement);
router.get('/:id/history', canRead, getAnnouncementHistory);
router.put('/:id', canEdit, validateBody(updateAnnouncementSchema), updateAnnouncement);
router.delete('/:id', canEdit, deleteAnnouncement);
router.post('/:id/submit', canSubmit, submitAnnouncement);

export default router;
```

### `backend/src/routes/index.js`

**Purpose:** UPDATED. Mounts /api/announcements.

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
router.use('/announcements', announcementRoutes);

router.get('/dashboard/summary', requireDb, authenticate, requirePermission(PERMISSIONS.DASHBOARD_READ), getDashboardSummary);

const screensRead = [requireDb, authenticate, requirePermission(PERMISSIONS.SCREENS_READ)];
router.get('/screens', ...screensRead, listScreens);
router.get('/screens/:id', ...screensRead, getScreen);
router.get('/screens/:id/status', ...screensRead, getScreenStatus);

router.get('/simulator/screens/:id/content', requireDb, getSimulatorContent);

export default router;
```

### `backend/src/services/expiryJob.js`

**Purpose:** NEW. Background job that expires due announcements every minute.

```javascript
import { isDbConnected } from '../config/db.js';
import { expireDueAnnouncements } from './announcementService.js';

let timer = null;

/**
 * Every minute, mark announcements whose end time has passed as EXPIRED.
 * (Reads also expire due items on demand, so the UI is current even between runs.)
 */
export function startAnnouncementExpiryJob(intervalMs = 60_000) {
  if (timer) return timer;
  const tick = async () => {
    if (!isDbConnected()) return;
    try {
      const n = await expireDueAnnouncements();
      if (n) console.log(`[expiry] ${n} announcement(s) marked expired`);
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

### `backend/src/server.js`

**Purpose:** UPDATED. Starts and stops the expiry job.

```javascript
import http from 'node:http';
import { createApp } from './app.js';
import { connectWithRetry, disconnectDb } from './config/db.js';
import { assertValidEnv, env } from './config/env.js';
import { startAnnouncementExpiryJob, stopAnnouncementExpiryJob } from './services/expiryJob.js';

assertValidEnv();

const app = createApp();
const server = http.createServer(app);
// Socket.IO is attached to this same `server` in Phase 5.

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

### `backend/src/controllers/screens.controller.js`

**Purpose:** UPDATED. `?assignable=true` filter by the user's department.

```javascript
import { CONNECTION_STATUS, INTEGRATION_MODES } from '../config/constants.js';
import { env } from '../config/env.js';
import { PERMISSIONS, hasPermission } from '../config/permissions.js';
import { Screen } from '../models/index.js';
import { effectiveConnectionStatus, statusNote, toScreenDTO } from '../services/screenStatus.js';
import { ApiError } from '../utils/ApiError.js';
import { ok, paginationMeta, parsePagination } from '../utils/apiResponse.js';
import { assertObjectId, pickEnum } from '../utils/validators.js';

const POPULATE = [
  { path: 'campus', select: 'name code timezone' },
  { path: 'departments', select: 'name code' },
  { path: 'gateway', select: 'name status lastHeartbeatAt isSimulated type' },
];

export async function listScreens(req, res) {
  const pg = parsePagination(req.query);
  const filter = { isActive: true };

  if (req.query.campus) filter.campus = assertObjectId(req.query.campus, 'campus');
  if (req.query.department) filter.departments = assertObjectId(req.query.department, 'department');
  // ?assignable=true → only screens this user may target with announcements
  if (req.query.assignable === 'true' && !hasPermission(req.user.role, PERMISSIONS.SCREENS_TARGET_ANY)) {
    filter.departments = req.user.department ? req.user.department : { $in: [] }; // no department → no screens
  }
  const mode = pickEnum(req.query.integrationMode, INTEGRATION_MODES);
  if (mode) filter.integrationMode = mode;
  if (typeof req.query.search === 'string' && req.query.search.trim()) {
    const safe = req.query.search.trim().slice(0, 50).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    filter.$or = [{ name: new RegExp(safe, 'i') }, { building: new RegExp(safe, 'i') }, { code: new RegExp(safe, 'i') }];
  }

  const now = new Date();
  // Status is derived from heartbeat age (see screenStatus.js), so translate it into a time filter.
  const status = pickEnum(req.query.status, CONNECTION_STATUS);
  if (status) {
    const cutoff = new Date(now.getTime() - env.screenHeartbeatTimeoutSeconds * 1000);
    if (status === 'unknown') filter.lastHeartbeatAt = null;
    if (status === 'online') filter.lastHeartbeatAt = { $gte: cutoff };
    if (status === 'offline') filter.lastHeartbeatAt = { $lt: cutoff, $ne: null };
  }

  const [items, total] = await Promise.all([
    Screen.find(filter).populate(POPULATE).sort({ name: 1 }).skip(pg.skip).limit(pg.limit),
    Screen.countDocuments(filter),
  ]);

  return ok(res, items.map((s) => toScreenDTO(s, now)), paginationMeta(pg, total));
}

export async function getScreen(req, res) {
  assertObjectId(req.params.id);
  const screen = await Screen.findById(req.params.id).populate(POPULATE);
  if (!screen) throw ApiError.notFound('Screen not found');
  return ok(res, toScreenDTO(screen));
}

export async function getScreenStatus(req, res) {
  assertObjectId(req.params.id);
  const screen = await Screen.findById(req.params.id)
    .select('name code integrationMode isDemo lastHeartbeatAt lastStatusChangeAt lastSuccessfulDeliveryAt gateway controller capabilities')
    .populate({ path: 'gateway', select: 'name status lastHeartbeatAt isSimulated' })
    .lean();
  if (!screen) throw ApiError.notFound('Screen not found');

  return ok(res, {
    screenId: screen._id,
    name: screen.name,
    code: screen.code,
    integrationMode: screen.integrationMode,
    isDemo: screen.isDemo,
    connectionStatus: effectiveConnectionStatus(screen),
    lastHeartbeatAt: screen.lastHeartbeatAt,
    lastStatusChangeAt: screen.lastStatusChangeAt,
    lastSuccessfulDeliveryAt: screen.lastSuccessfulDeliveryAt,
    gateway: screen.gateway
      ? {
          id: screen.gateway._id,
          name: screen.gateway.name,
          status: effectiveConnectionStatus(screen.gateway),
          isSimulated: screen.gateway.isSimulated,
        }
      : null,
    displayConfirmationSupported: Boolean(screen.capabilities?.displayConfirmation),
    note: statusNote(screen),
    checkedAt: new Date().toISOString(),
  });
}
```

### `backend/src/controllers/simulator.controller.js`

**Purpose:** UPDATED. Serves only content inside its start–end window.

```javascript
import { env } from '../config/env.js';
import { ANNOUNCEMENT_STATUS, PRIORITY_WEIGHT } from '../config/constants.js';
import { Announcement, Screen } from '../models/index.js';
import { ApiError } from '../utils/ApiError.js';
import { ok } from '../utils/apiResponse.js';
import { assertObjectId } from '../utils/validators.js';

/**
 * Content feed for the BROWSER LED SIMULATOR only.
 * Only screens with integrationMode "simulated" are served here, so a simulator tab can never be
 * mistaken for a real hardware delivery path.
 */
export async function getSimulatorContent(req, res) {
  assertObjectId(req.params.id);
  const screen = await Screen.findById(req.params.id)
    .select('name code integrationMode isDemo dimensions campus building location')
    .populate({ path: 'campus', select: 'name timezone' })
    .lean();
  if (!screen) throw ApiError.notFound('Screen not found');
  if (screen.integrationMode !== 'simulated') {
    throw ApiError.conflict('This screen uses hardware integration and cannot be rendered by the simulator');
  }

  const now = new Date();
  const candidates = await Announcement.find({
    status: ANNOUNCEMENT_STATUS.PUBLISHED,
    targetScreens: screen._id,
    // Only content inside its display window.
    $and: [
      { $or: [{ startAt: null }, { startAt: { $lte: now } }] },
      { $or: [{ endAt: null }, { endAt: { $gt: now } }] },
    ],
  })
    .select('title category priority contentType content displaySettings isEmergency publishedAt startAt endAt')
    .populate({ path: 'content.media', select: 'kind mimeType storedName' })
    .sort({ publishedAt: -1 })
    .limit(20)
    .lean();

  // Emergency first, then priority, then most recent.
  candidates.sort(
    (a, b) =>
      Number(b.isEmergency) - Number(a.isEmergency) ||
      (PRIORITY_WEIGHT[b.priority] || 0) - (PRIORITY_WEIGHT[a.priority] || 0) ||
      new Date(b.publishedAt) - new Date(a.publishedAt),
  );

  return ok(res, {
    mode: 'simulation',
    screen: {
      id: screen._id,
      name: screen.name,
      code: screen.code,
      isDemo: screen.isDemo,
      building: screen.building,
      location: screen.location,
      dimensions: screen.dimensions,
      timezone: screen.campus?.timezone || env.collegeTimezone,
    },
    // Rotation playlist; empty until announcements are published (Phase 3–5).
    playlist: candidates,
    serverTime: now.toISOString(),
  });
}
```

### `backend/src/controllers/dashboard.controller.js`

**Purpose:** UPDATED. Uses the renamed PENDING status.

```javascript
import { getDbState } from '../config/db.js';
import { ANNOUNCEMENT_STATUS } from '../config/constants.js';
import { Announcement, AuditLog, Gateway, Schedule, Screen } from '../models/index.js';
import { effectiveConnectionStatus } from '../services/screenStatus.js';
import { ok } from '../utils/apiResponse.js';

export async function getDashboardSummary(_req, res) {
  const now = new Date();

  const [screens, gateways, totalAnnouncements, pending, published, scheduled, recentActivity] = await Promise.all([
    Screen.find({ isActive: true }).select('lastHeartbeatAt integrationMode isDemo').lean(),
    Gateway.find({ isActive: true }).select('lastHeartbeatAt isSimulated').lean(),
    Announcement.countDocuments({}),
    Announcement.countDocuments({ status: ANNOUNCEMENT_STATUS.PENDING }),
    Announcement.countDocuments({ status: ANNOUNCEMENT_STATUS.PUBLISHED }),
    Schedule.countDocuments({ isActive: true }),
    AuditLog.find({})
      .sort({ createdAt: -1 })
      .limit(10)
      .populate({ path: 'actor', select: 'name role' })
      .lean(),
  ]);

  const screenCounts = { total: screens.length, online: 0, offline: 0, unknown: 0, simulated: 0, hardware: 0, demo: 0 };
  for (const s of screens) {
    screenCounts[effectiveConnectionStatus(s, now)] += 1;
    screenCounts[s.integrationMode] += 1;
    if (s.isDemo) screenCounts.demo += 1;
  }

  const gatewayCounts = { total: gateways.length, online: 0, offline: 0, unknown: 0 };
  for (const g of gateways) gatewayCounts[effectiveConnectionStatus(g, now)] += 1;

  return ok(res, {
    screens: screenCounts,
    gateways: gatewayCounts,
    announcements: { total: totalAnnouncements, pendingApproval: pending, published },
    schedules: { active: scheduled },
    recentActivity: recentActivity.map((a) => ({
      id: a._id,
      action: a.action,
      entityType: a.entityType,
      message: a.message,
      outcome: a.outcome,
      actor: a.actor ? { name: a.actor.name, role: a.actor.role } : { name: 'System', role: 'system' },
      at: a.createdAt,
    })),
    systemHealth: {
      api: 'up',
      database: getDbState(),
      uptimeSeconds: Math.round(process.uptime()),
    },
    generatedAt: now.toISOString(),
  });
}
```

### `backend/scripts/migrate-phase3.js`

**Purpose:** NEW. Database migration for the renamed status and field, new defaults and indexes.

```javascript
/**
 * Phase 3 database migration (idempotent — safe to run more than once).
 *   1. Announcement status "pending_approval" → "pending"; "archived" → "expired".
 *   2. Renames announcements.expiresAt → endAt (where endAt is not already set).
 *   3. Adds startAt / timezone / lastEditedBy / expiredAt defaults.
 *   4. Approval logs: fromStatus/toStatus "pending_approval" → "pending".
 *   5. Builds the new announcement indexes.
 * Usage:  npm run migrate:phase3
 */
import mongoose from 'mongoose';
import { env } from '../src/config/env.js';
import { Announcement } from '../src/models/index.js';

async function main() {
  console.log(`[migrate] Connecting to ${env.mongodbUri.replace(/\/\/[^@]*@/, '//***@')}`);
  await mongoose.connect(env.mongodbUri, { serverSelectionTimeoutMS: 8000 });
  const anns = mongoose.connection.collection('announcements'); // raw: bypasses the new enum
  const logs = mongoose.connection.collection('approvallogs');

  const r1 = await anns.updateMany({ status: 'pending_approval' }, { $set: { status: 'pending' } });
  const r2 = await anns.updateMany({ status: 'archived' }, { $set: { status: 'expired' } });
  console.log(`[migrate] Status pending_approval → pending: ${r1.modifiedCount}; archived → expired: ${r2.modifiedCount}`);

  const r3 = await anns.updateMany({ expiresAt: { $exists: true }, endAt: { $exists: false } }, { $rename: { expiresAt: 'endAt' } });
  const r4 = await anns.updateMany({ expiresAt: { $exists: true } }, { $unset: { expiresAt: '' } });
  console.log(`[migrate] expiresAt → endAt: ${r3.modifiedCount} (leftover removed: ${r4.modifiedCount})`);

  for (const [field, value] of [['startAt', null], ['endAt', null], ['timezone', env.collegeTimezone], ['lastEditedBy', null], ['expiredAt', null]]) {
    const r = await anns.updateMany({ [field]: { $exists: false } }, { $set: { [field]: value } });
    console.log(`[migrate] Default ${field}: ${r.modifiedCount}`);
  }

  for (const f of ['fromStatus', 'toStatus']) {
    const r = await logs.updateMany({ [f]: 'pending_approval' }, { $set: { [f]: 'pending' } });
    console.log(`[migrate] approvallogs.${f} renamed: ${r.modifiedCount}`);
  }

  await Announcement.syncIndexes();
  console.log('[migrate] Announcement indexes synced');
  console.log('[migrate] Done.');
}

main()
  .catch((err) => {
    console.error('[migrate] Failed:', err.message);
    process.exitCode = 1;
  })
  .finally(() => mongoose.disconnect());
```

---

## Backend — tests

### `backend/tests/announcements.test.js`

**Purpose:** NEW. Phase 3 integration tests (create, invalid data, update/delete, unauthorized access, submit, search/filters/pagination, expiry, history).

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
    assert.ok(ids.includes(String(u.admin._id)));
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
      { ...base, title: 'ECE Placement drive TCS', category: 'placements', status: 'published', publishedAt: new Date(), endAt: new Date(Date.now() + 864e5) },
      { ...base, title: 'ECE Holiday Diwali', category: 'holidays', status: 'approved', endAt: new Date(Date.now() + 864e5) },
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
      { ...base, title: 'Expired published', status: 'published', publishedAt: new Date(Date.now() - 864e5) },
      { ...base, title: 'Expired approved', status: 'approved' },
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
      title: 'About to expire', content: { text: 'x' }, createdBy: u.staff._id, status: 'published',
      publishedAt: new Date(Date.now() - 7200e3), endAt: new Date(Date.now() - 1000),
    });
    const res = await request(app).get(`/api/announcements/${a._id}`).set(bearer(u.staff)).expect(200);
    assert.equal(res.body.data.status, 'expired');
  });

  it('expired and not-yet-started content is excluded from the simulator feed', async () => {
    await Announcement.create([
      { title: 'Live now', content: { text: 'live' }, createdBy: u.staff._id, status: 'published', publishedAt: new Date(), targetScreens: [s.shared._id], startAt: new Date(Date.now() - 3600e3), endAt: new Date(Date.now() + 3600e3) },
      { title: 'Starts tomorrow', content: { text: 'later' }, createdBy: u.staff._id, status: 'published', publishedAt: new Date(), targetScreens: [s.shared._id], startAt: new Date(Date.now() + 864e5), endAt: new Date(Date.now() + 2 * 864e5) },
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

### `backend/tests/announcementPolicy.test.js`

**Purpose:** NEW. Exhaustive permission-matrix unit tests (run without a database).

```javascript
// Exhaustive unit tests of announcement creation and permission rules — no database needed.
// These run the exact functions the API uses (src/services/announcementPolicy.js).
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { ANNOUNCEMENT_STATUS_VALUES, ROLE_VALUES } from '../src/config/constants.js';
import {
  assertCategoryAllowed,
  basicSubmissionProblems,
  canView,
  changeDenial,
  computeActions,
  normaliseAnimation,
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

  it('approve flag: pending + Principal or Super Admin only', () => {
    for (const role of ROLE_VALUES) {
      for (const status of ANNOUNCEMENT_STATUS_VALUES) {
        const want = status === 'pending' && ['principal', 'super_admin'].includes(role);
        assert.equal(computeActions(user(role), ann(status, { mine: false })).canApprove, want, `${role} ${status}`);
      }
    }
  });

  it('publish flag: approved/scheduled/published + LED Operator or Super Admin only', () => {
    for (const role of ROLE_VALUES) {
      for (const status of ANNOUNCEMENT_STATUS_VALUES) {
        const want = ['approved', 'scheduled', 'published'].includes(status) && ['led_operator', 'super_admin'].includes(role);
        assert.equal(computeActions(user(role), ann(status, { mine: false })).canPublish, want, `${role} ${status}`);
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
```

### `backend/tests/utils.test.js`

**Purpose:** NEW. Timezone and sanitising unit tests.

```javascript
// Pure unit tests for Phase 3 helpers — no database or HTTP.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { parseDateInput, toZonedInputValue } from '../src/utils/datetime.js';
import { escapeRegex, sanitizeLine, sanitizeText, stripMongoOperators } from '../src/utils/sanitize.js';

describe('parseDateInput (college timezone)', () => {
  it('interprets wall-clock input in Asia/Kolkata', () => {
    assert.equal(parseDateInput('2026-12-10T09:00', 'Asia/Kolkata').toISOString(), '2026-12-10T03:30:00.000Z');
    assert.equal(parseDateInput('2026-12-10 23:45:30', 'Asia/Kolkata').toISOString(), '2026-12-10T18:15:30.000Z');
  });

  it('respects explicit offsets', () => {
    assert.equal(parseDateInput('2026-12-10T03:30:00Z', 'Asia/Kolkata').toISOString(), '2026-12-10T03:30:00.000Z');
    assert.equal(parseDateInput('2026-12-10T09:00:00+05:30', 'America/New_York').toISOString(), '2026-12-10T03:30:00.000Z');
  });

  it('handles daylight-saving zones and rejects impossible times', () => {
    assert.equal(parseDateInput('2026-07-01T12:00', 'America/New_York').toISOString(), '2026-07-01T16:00:00.000Z');
    assert.equal(parseDateInput('2026-03-08T02:30', 'America/New_York'), null); // skipped by DST
    assert.equal(parseDateInput('2026-02-31T10:00', 'Asia/Kolkata'), null);
    assert.equal(parseDateInput('tomorrow', 'Asia/Kolkata'), null);
  });

  it('formats back for datetime-local inputs', () => {
    assert.equal(toZonedInputValue(new Date('2026-12-10T03:30:00Z'), 'Asia/Kolkata'), '2026-12-10T09:00');
  });
});

describe('sanitisation', () => {
  it('strips HTML tags and control characters', () => {
    assert.equal(sanitizeLine('<b>Exam</b>\n  schedule <script>alert(1)</script>'), 'Exam schedule alert(1)');
    assert.equal(sanitizeText('line1\r\nline2\u0007\n\n\n\nline3'), 'line1\nline2\n\nline3');
    assert.equal(sanitizeText('zero​width'), 'zerowidth');
  });

  it('keeps ordinary punctuation such as < and > in maths', () => {
    assert.equal(sanitizeLine('Marks 5 < 10 and 10 > 5'), 'Marks 5 < 10 and 10 > 5');
  });

  it('removes MongoDB operators and dotted keys', () => {
    assert.deepEqual(stripMongoOperators({ a: { $gt: 1 }, 'b.c': 2, d: [{ $where: 'x', e: 1 }] }), { a: {}, d: [{ e: 1 }] });
  });

  it('escapes regex special characters', () => {
    assert.ok(new RegExp(escapeRegex('C++ (lab)')).test('C++ (lab) notice'));
  });
});
```

### `backend/tests/api.integration.test.js`

**Purpose:** UPDATED. Uses endAt and the `pending` status.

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
    publishedAt: new Date(Date.now() - 7200e3), endAt: new Date(Date.now() - 3600e3), targetScreens: [sim._id],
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

### `backend/tests/models.test.js`

**Purpose:** UPDATED. Window validation and removed-status tests.

```javascript
// Schema validation tests — no database connection needed (doc.validate() runs in memory).

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import mongoose from 'mongoose';
import { Announcement, Campus, Media, Schedule, Screen } from '../src/models/index.js';

const id = () => new mongoose.Types.ObjectId();

async function validationErrors(doc) {
  try {
    await doc.validate();
    return {};
  } catch (err) {
    return err.errors || {};
  }
}

describe('Announcement model', () => {
  it('accepts a valid scrolling text announcement', async () => {
    const a = new Announcement({ title: 'Mid exams', category: 'examination', content: { text: 'Exams start Monday' }, createdBy: id() });
    assert.deepEqual(await validationErrors(a), {});
    assert.match(a.contentHash, /^[a-f0-9]{64}$/);
  });

  it('requires text for text announcements', async () => {
    const a = new Announcement({ title: 'No text', createdBy: id() });
    assert.ok((await validationErrors(a))['content.text']);
  });

  it('requires media for image announcements', async () => {
    const a = new Announcement({ title: 'Poster', contentType: 'image', createdBy: id() });
    assert.ok((await validationErrors(a))['content.media']);
  });

  it('rejects invalid colors', async () => {
    const a = new Announcement({ title: 'Colors', content: { text: 'x' }, displaySettings: { textColor: 'red' }, createdBy: id() });
    assert.ok((await validationErrors(a))['displaySettings.textColor']);
  });

  it('forces emergency category to emergency priority', async () => {
    const a = new Announcement({ title: 'Fire drill', category: 'emergency', content: { text: 'Evacuate' }, createdBy: id() });
    await a.validate();
    assert.equal(a.priority, 'emergency');
    assert.equal(a.isEmergency, true);
  });

  it('rejects emergency priority on non-emergency announcements', async () => {
    const a = new Announcement({ title: 'Sneaky', category: 'general', priority: 'emergency', content: { text: 'x' }, createdBy: id() });
    assert.ok((await validationErrors(a)).priority);
  });

  it('rejects an end time before the start time', async () => {
    const a = new Announcement({
      title: 'Window', content: { text: 'x' }, createdBy: id(),
      startAt: new Date('2026-12-10T10:00:00Z'), endAt: new Date('2026-12-10T09:00:00Z'),
    });
    assert.ok((await validationErrors(a)).endAt);
  });

  it('rejects the removed "pending_approval" status', async () => {
    const a = new Announcement({ title: 'Old status', status: 'pending_approval', content: { text: 'x' }, createdBy: id() });
    assert.ok((await validationErrors(a)).status);
  });

  it('requires a reason when rejected', async () => {
    const a = new Announcement({ title: 'Rejected one', status: 'rejected', content: { text: 'x' }, createdBy: id() });
    assert.ok((await validationErrors(a)).rejectionReason);
  });

  it('produces the same hash for duplicate content regardless of case/whitespace', async () => {
    const a = new Announcement({ title: 'Holiday ', content: { text: 'Closed Friday' }, createdBy: id() });
    const b = new Announcement({ title: 'holiday', content: { text: ' closed friday' }, createdBy: id() });
    await a.validate();
    await b.validate();
    assert.equal(a.contentHash, b.contentHash);
  });
});

describe('Screen model', () => {
  const base = { name: 'Gate', code: 'GATE', campus: id(), dimensions: { widthPx: 128, heightPx: 32 } };

  it('accepts a simulated demo screen', async () => {
    assert.deepEqual(await validationErrors(new Screen({ ...base, isDemo: true })), {});
  });

  it('requires a gateway for hardware screens', async () => {
    const s = new Screen({ ...base, integrationMode: 'hardware', controller: { brand: 'other', protocol: 'lan_tcp' } });
    assert.ok((await validationErrors(s)).gateway);
  });

  it('does not allow demo screens to claim hardware integration', async () => {
    const s = new Screen({ ...base, isDemo: true, integrationMode: 'hardware', gateway: id(), controller: { brand: 'other', protocol: 'lan_tcp' } });
    assert.ok((await validationErrors(s)).isDemo);
  });

  it('does not allow hardware screens to use the simulated controller', async () => {
    const s = new Screen({ ...base, integrationMode: 'hardware', gateway: id(), controller: { brand: 'simulated', protocol: 'simulated' } });
    assert.ok((await validationErrors(s)).controller);
  });
});

describe('Campus model', () => {
  it('rejects an invalid timezone', async () => {
    const c = new Campus({ name: 'Main', code: 'MAIN', timezone: 'Mars/Olympus' });
    assert.ok((await validationErrors(c)).timezone);
  });

  it('defaults to Asia/Kolkata', () => {
    assert.equal(new Campus({ name: 'Main', code: 'MAIN' }).timezone, 'Asia/Kolkata');
  });
});

describe('Media model', () => {
  const base = { originalName: 'poster.png', storedName: `${'a'.repeat(32)}.png`, checksumSha256: 'b'.repeat(64), storage: { key: 'uploads/x' }, uploadedBy: id() };

  it('rejects executable mime types', async () => {
    const m = new Media({ ...base, mimeType: 'application/x-msdownload', kind: 'image', sizeBytes: 100 });
    assert.ok((await validationErrors(m)).mimeType);
  });

  it('rejects oversize images', async () => {
    const m = new Media({ ...base, mimeType: 'image/png', kind: 'image', sizeBytes: 50 * 1024 * 1024 });
    assert.ok((await validationErrors(m)).sizeBytes);
  });

  it('rejects mismatched kind and mime type', async () => {
    const m = new Media({ ...base, mimeType: 'video/mp4', kind: 'image', sizeBytes: 100 });
    assert.ok((await validationErrors(m)).kind);
  });
});

describe('Schedule model', () => {
  const base = { announcement: id(), screens: [id()], createdBy: id(), startTime: '09:00', endTime: '17:00' };

  it('rejects endDate before startDate', async () => {
    const s = new Schedule({ ...base, startDate: '2026-12-10', endDate: '2026-12-01' });
    assert.ok((await validationErrors(s)).endDate);
  });

  it('requires weekdays for weekly recurrence', async () => {
    const s = new Schedule({ ...base, startDate: '2026-12-01', endDate: '2026-12-31', recurrence: { type: 'weekly', daysOfWeek: [] } });
    assert.ok((await validationErrors(s))['recurrence.daysOfWeek']);
  });

  it('requires at least one screen', async () => {
    const s = new Schedule({ ...base, screens: [], startDate: '2026-12-01', endDate: '2026-12-01' });
    assert.ok((await validationErrors(s)).screens);
  });
});
```

---

## Frontend — shared

### `frontend/src/api/endpoints.js`

**Purpose:** UPDATED. Adds announcementsApi.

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

### `frontend/src/auth/permissions.js`

**Purpose:** UPDATED. Permission names used by announcement pages.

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

### `frontend/src/components/auth/ProtectedRoute.jsx`

**Purpose:** UPDATED. `anyOf` permission guard.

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
 *  - missing permission (`permission` = all required, `anyOf` = one of) → 403 page
 * The backend enforces the same rules; this only keeps the UI consistent.
 */
export default function ProtectedRoute({ permission, anyOf, children }) {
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

  if ((permission && !can(permission)) || (anyOf && !anyOf.some((p) => can(p)))) {
    return <ForbiddenPage />;
  }

  return children ?? <Outlet />;
}
```

### `frontend/src/components/ui/ToastContext.js`

**Purpose:** NEW. Toast context and useToast hook.

```javascript
import { createContext, useContext } from 'react';

export const ToastContext = createContext(null);

/** const toast = useToast(); toast.success('Saved'); toast.error('Failed'); */
export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used inside <ToastProvider>');
  return ctx;
}
```

### `frontend/src/components/ui/ToastProvider.jsx`

**Purpose:** NEW. Success and error toast notifications.

```jsx
import { CheckCircle2, X, XCircle } from 'lucide-react';
import { useCallback, useMemo, useRef, useState } from 'react';
import { ToastContext } from './ToastContext.js';

/** App-wide success/error notifications. Sits above the mobile bottom nav. */
export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const idRef = useRef(0);

  const dismiss = useCallback((id) => setToasts((t) => t.filter((x) => x.id !== id)), []);

  const push = useCallback(
    (type, message, ms = 4000) => {
      idRef.current += 1;
      const id = idRef.current;
      setToasts((t) => [...t.slice(-2), { id, type, message }]);
      setTimeout(() => dismiss(id), ms);
    },
    [dismiss],
  );

  const api = useMemo(
    () => ({ success: (m) => push('success', m), error: (m) => push('error', m, 6000) }),
    [push],
  );

  return (
    <ToastContext.Provider value={api}>
      {children}
      <div className="pointer-events-none fixed inset-x-0 bottom-20 z-[60] flex flex-col items-center gap-2 px-4 md:bottom-6 md:items-end">
        {toasts.map((t) => {
          const ok = t.type === 'success';
          const Icon = ok ? CheckCircle2 : XCircle;
          return (
            <div
              key={t.id}
              role={ok ? 'status' : 'alert'}
              className={`pointer-events-auto flex w-full max-w-sm items-start gap-2 rounded-xl px-4 py-3 text-sm shadow-lg ring-1 ${
                ok ? 'bg-emerald-600 text-white ring-emerald-700' : 'bg-red-600 text-white ring-red-700'
              }`}
            >
              <Icon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
              <p className="flex-1">{t.message}</p>
              <button type="button" onClick={() => dismiss(t.id)} aria-label="Dismiss" className="opacity-80 hover:opacity-100">
                <X className="h-4 w-4" />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}
```

### `frontend/src/main.jsx`

**Purpose:** UPDATED. Wraps the app in ToastProvider.

```jsx
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App.jsx';
import { AuthProvider } from './auth/AuthProvider.jsx';
import { ToastProvider } from './components/ui/ToastProvider.jsx';
import './index.css';

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <BrowserRouter>
      <AuthProvider>
        <ToastProvider>
          <App />
        </ToastProvider>
      </AuthProvider>
    </BrowserRouter>
  </StrictMode>,
);
```

### `frontend/src/index.css`

**Purpose:** UPDATED. led-progress animation for the display-duration bar.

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

@media (prefers-reduced-motion: reduce) {
  .led-marquee {
    animation-duration: 60s !important;
  }
}
```

### `frontend/src/utils/announcementMeta.js`

**Purpose:** NEW. Category, status, priority and sort labels and colours.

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
};
```

### `frontend/src/utils/datetime.js`

**Purpose:** NEW. College-timezone helpers for datetime-local inputs and display.

```javascript
// The college timezone is used for every date entered or shown in announcements,
// so a phone set to another timezone still schedules in campus time.
export const COLLEGE_TZ = 'Asia/Kolkata';

const pad = (n) => String(n).padStart(2, '0');

/** Date → "YYYY-MM-DDTHH:mm" in the college timezone (value for <input type="datetime-local">). */
export function toCollegeInput(value, timeZone = COLLEGE_TZ) {
  if (!value) return '';
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', {
      timeZone,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    })
      .formatToParts(new Date(value))
      .map((p) => [p.type, p.value]),
  );
  return `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}`;
}

/** A datetime-local value `hours` from now, rounded up to the next 15 minutes. */
export function collegeInputFromNow(hours) {
  const d = new Date(Date.now() + hours * 3600e3);
  d.setMinutes(Math.ceil(d.getMinutes() / 15) * 15, 0, 0);
  return toCollegeInput(d);
}

/** Compare two datetime-local strings (same timezone, so string order = time order). */
export const isBefore = (a, b) => Boolean(a && b && a < b);

export function formatCollege(value, opts = { dateStyle: 'medium', timeStyle: 'short' }) {
  if (!value) return '—';
  return new Intl.DateTimeFormat('en-IN', { timeZone: COLLEGE_TZ, ...opts }).format(new Date(value));
}

export function formatWindow(startAt, endAt) {
  if (!startAt && !endAt) return 'Not scheduled yet';
  return `${formatCollege(startAt)} → ${formatCollege(endAt)}`;
}

export { pad };
```

### `frontend/src/components/announcements/AnnouncementBadges.jsx`

**Purpose:** NEW. Status, category and priority badges.

```jsx
import { AlertTriangle } from 'lucide-react';
import { categoryLabel, priorityLabel, statusMeta } from '../../utils/announcementMeta.js';

const pill = 'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset';

export function AnnouncementStatusBadge({ status }) {
  const m = statusMeta(status);
  return <span className={`${pill} ${m.cls}`}>{m.label}</span>;
}

export function CategoryBadge({ category }) {
  const emergency = category === 'emergency';
  return (
    <span className={`${pill} ${emergency ? 'bg-red-600 text-white ring-red-600' : 'bg-navy-50 text-navy-700 ring-navy-100'}`}>
      {emergency && <AlertTriangle className="h-3 w-3" aria-hidden />}
      {categoryLabel(category)}
    </span>
  );
}

export function PriorityBadge({ priority }) {
  if (priority === 'normal' || !priority) return null;
  const cls =
    priority === 'emergency' ? 'bg-red-50 text-red-700 ring-red-200' : priority === 'high' ? 'bg-orange-50 text-orange-700 ring-orange-200' : 'bg-slate-50 text-slate-500 ring-slate-200';
  return <span className={`${pill} ${cls}`}>{priorityLabel(priority)} priority</span>;
}
```

### `frontend/src/components/announcements/LedPreview.jsx`

**Purpose:** NEW. Simulated LED preview with screen-size selector, duration bar and clipping warning.

```jsx
import { MonitorPlay } from 'lucide-react';
import { useState } from 'react';
import LedDisplay from '../led/LedDisplay.jsx';

const FALLBACK = { name: 'Generic 384 × 96 panel', dimensions: { widthPx: 384, heightPx: 96 } };

/**
 * SIMULATED preview of how an announcement could look on an LED panel of the selected size.
 * It is rendered in the browser only — it is not a physical screen and sends nothing to hardware.
 */
export default function LedPreview({ item, screens = [] }) {
  const options = screens.length ? screens : [FALLBACK];
  const [index, setIndex] = useState(0);
  const target = options[Math.min(index, options.length - 1)];
  const dims = target.dimensions || FALLBACK.dimensions;
  const duration = Number(item?.displaySettings?.durationSeconds) || 30;
  const tooBig = Number(item?.displaySettings?.fontSizePx) > dims.heightPx;

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 rounded bg-violet-600 px-2 py-0.5 text-[11px] font-bold uppercase tracking-wider text-white">
          <MonitorPlay className="h-3.5 w-3.5" aria-hidden /> Simulated preview
        </span>
        {options.length > 1 && (
          <label className="flex items-center gap-1.5 text-xs text-slate-600">
            Preview on
            <select
              value={index}
              onChange={(e) => setIndex(Number(e.target.value))}
              className="rounded-md border border-slate-200 bg-white px-2 py-1 text-xs"
            >
              {options.map((s, i) => (
                <option key={s._id || i} value={i}>{s.name}</option>
              ))}
            </select>
          </label>
        )}
      </div>

      <div className="rounded-xl bg-slate-900 p-2 sm:p-3">
        <LedDisplay key={`${dims.widthPx}x${dims.heightPx}`} item={item} dimensions={dims} />
        {/* Display-duration indicator: one pass = this announcement's slot in the rotation */}
        <div className="mt-2 h-1 overflow-hidden rounded bg-white/10" aria-hidden>
          <div key={duration} className="h-full origin-left bg-amber-400" style={{ animation: `led-progress ${duration}s linear infinite` }} />
        </div>
      </div>

      <p className="text-xs text-slate-500">
        {target.name} · {dims.widthPx}×{dims.heightPx} px · shows for {duration}s per rotation. This is a browser simulation, not a
        physical LED screen.
      </p>
      {tooBig && (
        <p className="text-xs font-medium text-amber-700">
          Font size ({item.displaySettings.fontSizePx}px) is taller than this panel ({dims.heightPx}px), so text will be clipped.
        </p>
      )}
    </div>
  );
}
```

---

## Frontend — pages and routes

### `frontend/src/pages/announcements/AnnouncementsPage.jsx`

**Purpose:** NEW. Announcements dashboard: status chips with counts, search, filters, sort, pagination (state kept in the URL).

```jsx
import { CalendarClock, ChevronRight, History, Megaphone, Monitor, Plus, Search, User } from 'lucide-react';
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

### `frontend/src/pages/announcements/AnnouncementFormPage.jsx`

**Purpose:** NEW. Create and edit form with validation, screen picker, schedule, display settings, live preview, Save draft and Save & submit.

```jsx
import { ArrowLeft, Save, Send } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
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

### `frontend/src/pages/announcements/AnnouncementDetailsPage.jsx`

**Purpose:** NEW. Details, preview, permission-driven actions, delete confirmation, history timeline.

```jsx
import { ArrowLeft, Clock, Pencil, Send, ShieldCheck, Trash2 } from 'lucide-react';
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
          {actions.canApprove && ' Approve/reject actions arrive in Phase 4.'}
        </p>
      )}
      {a.status === 'approved' && (
        <p className="flex items-start gap-2 rounded-xl bg-sky-50 px-4 py-3 text-sm text-sky-900 ring-1 ring-sky-200">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
          Approved and eligible for publishing by an LED Operator (publishing arrives in Phase 5).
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

### `frontend/src/pages/announcements/AnnouncementHistoryPage.jsx`

**Purpose:** NEW. Paginated activity feed.

```jsx
import { ArrowLeft, History } from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import { announcementsApi } from '../../api/endpoints.js';
import { roleLabel } from '../../auth/permissions.js';
import { Button } from '../../components/ui/Form.jsx';
import { EmptyState, ErrorState, LoadingState } from '../../components/ui/States.jsx';
import { useApi } from '../../hooks/useApi.js';
import { HISTORY_LABELS } from '../../utils/announcementMeta.js';
import { formatCollege } from '../../utils/datetime.js';
import { humanize, timeAgo } from '../../utils/format.js';

/** Activity across every announcement the user can see (own drafts for staff; everything for Principal/Admin). */
export default function AnnouncementHistoryPage() {
  const [params, setParams] = useSearchParams();
  const page = Number(params.get('page')) || 1;
  const feed = useApi((opts) => announcementsApi.activity({ page, limit: 20 }, opts), [page]);

  return (
    <div className="space-y-4">
      <Link to="/announcements" className="inline-flex items-center gap-1 text-sm font-medium text-navy-700 hover:underline">
        <ArrowLeft className="h-4 w-4" aria-hidden /> All announcements
      </Link>
      <div>
        <h1 className="text-xl font-bold text-slate-900 sm:text-2xl">Announcement history</h1>
        <p className="text-sm text-slate-500">Every create, edit, submission, deletion and expiry you are allowed to see</p>
      </div>

      {feed.loading && <LoadingState label="Loading history…" />}
      {feed.error && <ErrorState error={feed.error} onRetry={feed.reload} />}
      {feed.data?.length === 0 && <EmptyState icon={History} title="No activity yet" description="Actions on announcements will appear here." />}

      {feed.data?.length > 0 && (
        <ul className="divide-y divide-slate-100 rounded-2xl bg-white shadow-sm ring-1 ring-slate-200/70">
          {feed.data.map((e) => (
            <li key={e.id} className="flex items-start gap-3 p-4">
              <div className="min-w-0 flex-1">
                <p className="text-sm text-slate-800">
                  <span className="font-medium">{e.actor.name}</span>
                  {e.actor.role !== 'system' && <span className="text-slate-500"> ({roleLabel(e.actor.role)})</span>}{' '}
                  <span className="text-slate-600">{(HISTORY_LABELS[e.action] || humanize(e.action)).toLowerCase()}</span>
                </p>
                {e.announcementTitle === '(removed)' ? (
                  <p className="truncate text-sm text-slate-400">(announcement no longer available)</p>
                ) : (
                  <Link to={`/announcements/${e.announcementId}`} className="block truncate text-sm font-medium text-navy-700 hover:underline">
                    {e.announcementTitle}
                  </Link>
                )}
                {e.message && <p className="truncate text-xs text-slate-500">{e.message}</p>}
              </div>
              <time className="shrink-0 text-right text-xs text-slate-400" dateTime={e.at} title={formatCollege(e.at)}>
                {timeAgo(e.at)}
              </time>
            </li>
          ))}
        </ul>
      )}

      {feed.meta && feed.meta.totalPages > 1 && (
        <nav className="flex items-center justify-center gap-3 text-sm" aria-label="Pagination">
          <Button variant="secondary" disabled={page <= 1} onClick={() => setParams({ page: String(page - 1) })}>Previous</Button>
          <span className="text-slate-500">Page {feed.meta.page} of {feed.meta.totalPages}</span>
          <Button variant="secondary" disabled={page >= feed.meta.totalPages} onClick={() => setParams({ page: String(page + 1) })}>Next</Button>
        </nav>
      )}
    </div>
  );
}
```

### `frontend/src/App.jsx`

**Purpose:** UPDATED. Announcement routes with permission guards.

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
import UsersPage from './pages/UsersPage.jsx';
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
        <Route path="profile" element={<ProfilePage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  );
}
```

---

## Verification and docs

### `verify-phase3.ps1`

**Purpose:** NEW. PowerShell end-to-end check against the running backend.

```powershell
# Phase 3 end-to-end check: announcement CRUD, workflow, permissions, search and expiry rules
# against the RUNNING backend.
# Prerequisites: MongoDB running; `npm run migrate:phase3`; `npm run seed`; `npm run seed:demo-users`;
# backend `npm run dev`. Run from the project root:
#   powershell -ExecutionPolicy Bypass -File .\verify-phase3.ps1
# Creates a few announcements titled "[verify-phase3 …]" (one stays PENDING for Phase 4 testing).

param([string]$Api = 'http://localhost:5000/api')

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

# College-time "YYYY-MM-DDTHH:mm" N hours from now (IST = UTC+05:30)
function IstIn([double]$hours) { ([DateTime]::UtcNow.AddHours($hours + 5.5)).ToString('yyyy-MM-ddTHH:mm') }

Write-Host "`n0. Backend and demo accounts" -ForegroundColor Cyan
$h = Call GET '/health'
if ($h.Status -ne 200 -or $h.Body.data.database -ne 'connected') { Fail 'Backend/DB not ready'; exit 1 }
$pw = Read-Secret 'SEED_DEMO_PASSWORD'
$tok = @{}
foreach ($r in 'staff', 'principal', 'operator', 'viewer') {
    $res = Call POST '/auth/login' @{ email = "$r@college.local"; password = $pw }
    if ($res.Status -eq 200) { $tok[$r] = $res.Body.data.accessToken; Pass "$r signed in" }
    else { Fail "$r login failed ($($res.Status)). Run 'npm run seed:demo-users'."; exit 1 }
}

Write-Host "`n1. Screens staff may target" -ForegroundColor Cyan
$scr = Call GET '/screens?assignable=true&limit=50' $null $tok['staff']
$codes = @($scr.Body.data | ForEach-Object { $_.code })
Check 'Staff (CSE) can target CSE-DEPT and AUDITORIUM only' (($codes -contains 'CSE-DEPT') -and ($codes -contains 'AUDITORIUM') -and -not ($codes -contains 'MAIN-GATE')) "got: $($codes -join ',')"
$cseId = ($scr.Body.data | Where-Object code -eq 'CSE-DEPT')._id
$allScreens = (Call GET '/screens?limit=50' $null $tok['principal']).Body.data
$gateId = ($allScreens | Where-Object code -eq 'MAIN-GATE')._id

$stamp = Get-Date -Format 'HHmmss'
$body = @{
    title = "[verify-phase3 $stamp] Mid-semester exams"
    content = @{ text = 'Mid-semester exams begin Monday 9:30 AM. Check the notice board for your hall.' }
    category = 'examination'; priority = 'high'; contentType = 'scrolling_text'
    targetScreens = @($cseId); startAt = (IstIn 1); endAt = (IstIn 48)
    displaySettings = @{ textColor = '#FFD400'; backgroundColor = '#000000'; fontSizePx = 40; durationSeconds = 20; scrollSpeed = 6 }
}

Write-Host "`n2. Create" -ForegroundColor Cyan
$c = Call POST '/announcements' $body $tok['staff']
Expect 'Staff creates draft' $c 201
$id = $c.Body.data._id
Check 'Status is draft' ($c.Body.data.status -eq 'draft')
Expect 'Duplicate rejected' (Call POST '/announcements' $body $tok['staff']) 409 'DUPLICATE_ANNOUNCEMENT'
Expect 'Viewer cannot create' (Call POST '/announcements' $body $tok['viewer']) 403
Expect 'Operator cannot create' (Call POST '/announcements' $body $tok['operator']) 403
$bad = $body.Clone(); $bad.title = "[verify-phase3 $stamp] bad colour"; $bad.displaySettings = @{ textColor = 'yellow' }
Expect 'Invalid colour' (Call POST '/announcements' $bad $tok['staff']) 400 'VALIDATION_ERROR'
$em = $body.Clone(); $em.title = "[verify-phase3 $stamp] emergency"; $em.category = 'emergency'
Expect 'Staff cannot create emergency' (Call POST '/announcements' $em $tok['staff']) 403 'EMERGENCY_NOT_ALLOWED'
$gate = $body.Clone(); $gate.title = "[verify-phase3 $stamp] gate"; $gate.targetScreens = @($gateId)
Expect 'Staff cannot target Main Gate' (Call POST '/announcements' $gate $tok['staff']) 403 'SCREEN_NOT_ASSIGNABLE'
$inj = $body.Clone(); $inj.title = "[verify-phase3 $stamp] injection"; $inj.status = 'approved'
Expect 'Status injection rejected' (Call POST '/announcements' $inj $tok['staff']) 400 'VALIDATION_ERROR'

Write-Host "`n3. Update" -ForegroundColor Cyan
$u = Call PUT "/announcements/$id" @{ displaySettings = @{ fontSizePx = 32 } } $tok['staff']
Expect 'Owner updates draft' $u 200
Check 'Revision incremented' ($u.Body.data.revision -eq 2)
Expect 'Viewer update blocked' (Call PUT "/announcements/$id" @{ title = 'Viewer edit here' } $tok['viewer']) 403
Expect 'Principal update blocked (not owner)' (Call PUT "/announcements/$id" @{ title = 'Principal edit' } $tok['principal']) 403 'NOT_OWNER'
Expect 'Operator delete blocked' (Call DELETE "/announcements/$id" $null $tok['operator']) 403

Write-Host "`n4. Search, filters, pagination" -ForegroundColor Cyan
$s = Call GET "/announcements?search=verify-phase3%20$stamp&limit=50" $null $tok['staff']
Check 'Search finds the new announcement' (@($s.Body.data | Where-Object _id -eq $id).Count -eq 1)
$f = Call GET '/announcements?category=examination&status=draft&limit=50' $null $tok['staff']
Check 'Category+status filter' (@($f.Body.data | Where-Object { $_.category -ne 'examination' -or $_.status -ne 'draft' }).Count -eq 0)
$p = Call GET '/announcements?limit=1&page=1&sort=oldest' $null $tok['principal']
Check 'Pagination meta' (($p.Body.meta.limit -eq 1) -and ($p.Body.data.Count -le 1) -and ($p.Body.meta.totalPages -ge 1))
Expect 'Invalid sort rejected' (Call GET '/announcements?sort=random' $null $tok['staff']) 400 'VALIDATION_ERROR'

Write-Host "`n5. Submit" -ForegroundColor Cyan
$inc = Call POST '/announcements' @{ title = "[verify-phase3 $stamp] incomplete"; content = @{ text = 'No screens yet' }; category = 'general' } $tok['staff']
Expect 'Incomplete draft created' $inc 201
Expect 'Incomplete draft cannot be submitted' (Call POST "/announcements/$($inc.Body.data._id)/submit" $null $tok['staff']) 400 'SUBMISSION_INCOMPLETE'
$past = Call POST '/announcements' @{ title = "[verify-phase3 $stamp] past window"; content = @{ text = 'Old' }; category = 'general'; targetScreens = @($cseId); startAt = (IstIn -48); endAt = (IstIn -1) } $tok['staff']
Expect 'Past-window draft created' $past 201
Expect 'Expired window cannot be submitted' (Call POST "/announcements/$($past.Body.data._id)/submit" $null $tok['staff']) 400 'SUBMISSION_INCOMPLETE'
$sub = Call POST "/announcements/$id/submit" $null $tok['staff']
Expect 'Complete draft submitted' $sub 200
Check 'Status is pending' ($sub.Body.data.status -eq 'pending')
Expect 'Pending cannot be edited' (Call PUT "/announcements/$id" @{ title = 'Edit after submit' } $tok['staff']) 409 'NOT_EDITABLE'
$pv = Call GET "/announcements/$id" $null $tok['principal']
Check 'Principal sees it as approvable' ($pv.Body.data.actions.canApprove -eq $true)

Write-Host "`n6. Visibility" -ForegroundColor Cyan
$vl = Call GET '/announcements?limit=50' $null $tok['viewer']
Check 'Viewer sees published only' (@($vl.Body.data | Where-Object status -ne 'published').Count -eq 0)
Expect 'Viewer cannot open the pending item' (Call GET "/announcements/$id" $null $tok['viewer']) 404
Expect 'Operator cannot open the pending item' (Call GET "/announcements/$id" $null $tok['operator']) 404

Write-Host "`n7. Delete and history" -ForegroundColor Cyan
Expect 'Owner deletes draft' (Call DELETE "/announcements/$($inc.Body.data._id)" $null $tok['staff']) 200
Expect 'Deleted draft is gone' (Call GET "/announcements/$($inc.Body.data._id)" $null $tok['staff']) 404
Call DELETE "/announcements/$($past.Body.data._id)" $null $tok['staff'] | Out-Null
$hist = Call GET "/announcements/$id/history" $null $tok['staff']
$acts = @($hist.Body.data | ForEach-Object { $_.action })
Check 'History has create, update, submit' (($acts -contains 'announcement.create') -and ($acts -contains 'announcement.update') -and ($acts -contains 'announcement.submit'))

Write-Host ''
Write-Host "Left PENDING for Phase 4: $($body.title) ($id)"
if ($failures -eq 0) { Write-Host 'ALL PHASE 3 CHECKS PASSED' -ForegroundColor Green; exit 0 }
Write-Host "$failures CHECK(S) FAILED" -ForegroundColor Red; exit 1
```

### `docs/PHASE3.md`

**Purpose:** NEW. Changes, install, schema changes, security, testing, expected results and expected UI.

````markdown
# Phase 3: Announcement Management

Phase 3 adds the complete announcement system on top of Phases 1–2: create, edit, delete, submit, search, filter, sort, paginate, history and a simulated LED preview. Authentication and role permissions from Phase 2 apply to every new route. Approval (Phase 4) and publishing (Phase 5) aren't implemented yet. The PENDING and APPROVED states exist, and nothing bypasses the permission system to reach them.

## 1. What changed

### Backend: new files
| File | Purpose |
|---|---|
| `src/services/announcementPolicy.js` | Pure permission rules (no database): who can create, see, edit, delete, submit; screen targeting; submission requirements |
| `src/services/announcementService.js` | Database work for announcements, using the policy rules: create, update, delete, submit, duplicates, expiry, history |
| `src/controllers/announcementController.js` | Thin HTTP handlers |
| `src/routes/announcementRoutes.js` | `/api/announcements` routes with permission checks |
| `src/middleware/validationMiddleware.js` | `validateBody`, `validateQuery`, global `sanitizeBody` (strips `$operators`) |
| `src/validation/announcementSchemas.js` | Strict zod schemas with sanitising transforms |
| `src/services/expiryJob.js` | Marks due announcements EXPIRED every minute |
| `src/utils/datetime.js` | College-timezone conversion (wall clock ↔ UTC, DST-safe) |
| `src/utils/sanitize.js` | Tag/control-character stripping, regex escaping, Mongo operator stripping |
| `scripts/migrate-phase3.js` | Database migration |
| `tests/announcements.test.js`, `tests/announcementPolicy.test.js`, `tests/utils.test.js` | Tests |

### Backend: updated files
- `config/constants.js`: statuses `pending` (was `pending_approval`); new lists `EDITABLE_STATUSES`, `EXPIRABLE_STATUSES` and `TEXT_CONTENT_TYPES`.
- `config/permissions.js`: new `screens:target_any` (Super Admin, Principal) and `hasAnyPermission`.
- `models/Announcement.js`: `startAt`, `endAt`, `timezone`, `expiredAt`, `lastEditedBy`, new indexes, window validation.
- `middleware/roleMiddleware.js`: `requireAnyPermission`.
- `middleware/validate.js`: now re-exports from `validationMiddleware.js`.
- `controllers/screens.controller.js`: `?assignable=true`.
- `controllers/simulator.controller.js`: only content inside its start–end window.
- `controllers/dashboard.controller.js`: new status name.
- `routes/index.js`, `app.js`, `server.js` (expiry job), `package.json`.
- `tests/api.integration.test.js`, `tests/models.test.js`.

### Frontend: new files
- Pages: `src/pages/announcements/AnnouncementsPage.jsx`, `AnnouncementFormPage.jsx` (create and edit), `AnnouncementDetailsPage.jsx`, `AnnouncementHistoryPage.jsx`.
- Components: `src/components/announcements/LedPreview.jsx`, `AnnouncementBadges.jsx`; `src/components/ui/ToastProvider.jsx`, `ToastContext.js`.
- Utilities: `src/utils/announcementMeta.js`, `src/utils/datetime.js`.

### Frontend: updated files
`App.jsx` (routes), `main.jsx` (ToastProvider), `api/endpoints.js` (`announcementsApi`), `auth/permissions.js`, `components/auth/ProtectedRoute.jsx` (`anyOf`), `index.css` (duration animation).

## 2. Installation and run (Windows PowerShell)

No new npm packages are needed.

```powershell
cd $HOME\Projects\smart-campus-led\backend
npm run migrate:phase3          # database changes (safe to re-run)
npm test                        # see expected results below
npm run dev

# second terminal
cd $HOME\Projects\smart-campus-led\frontend
npm run dev                     # http://localhost:5173

# third terminal (project root)
powershell -ExecutionPolicy Bypass -File .\verify-phase3.ps1
```

If you're starting from a fresh database, run `npm run seed` and `npm run seed:demo-users` before `npm run dev`.

## 3. Database schema changes

| Collection | Change |
|---|---|
| `announcements` | **Renamed status** `pending_approval` → `pending`; `archived` removed (migrated to `expired`). **Renamed field** `expiresAt` → `endAt`. **New fields:** `startAt` (Date, UTC), `endAt` (Date, UTC), `timezone` (IANA, default `Asia/Kolkata`), `expiredAt`, `lastEditedBy` (User). **New validation:** `endAt` must be after `startAt`. **New indexes:** `{status, endAt}` for the expiry job, `{category, status, createdAt}` for filtering. Existing: `createdAt` and `updatedAt` timestamps, `revision`, soft delete (`isDeleted`, `deletedAt`, `deletedBy`). |
| `approvallogs` | Records `submitted` / `resubmitted` with `fromStatus` → `toStatus` (the migration renames old `pending_approval` values). |
| `notifications` | One `announcement_submitted` notification per Principal and Super Admin on each submission. |
| `auditlogs` | New actions: `announcement.create`, `announcement.update`, `announcement.delete`, `announcement.submit`, `announcement.expire`. |

## 4. Security notes

- **Authentication:** every route requires a JWT. Role permissions are checked before validation, and ownership is checked in the service.
- **Ownership:** staff can only edit, delete or submit their own DRAFT or REJECTED announcements. Other users' drafts return 404 to them. Users who can see an announcement but don't own it get 403 `NOT_OWNER`.
- **Status:** status changes only happen through workflow endpoints. A `status` or `createdBy` field in a body is rejected with 400.
- **Screens:** staff may only target screens assigned to their department. This is enforced on create, update and again at submission time.
- **Sanitising:**
  - HTML tags, control characters and zero-width characters are stripped from titles and messages.
  - `$operator` and dotted keys are removed from every request body.
  - Search terms are regex-escaped.
  - Query parameters are strictly validated: unknown parameters return 400, and `limit` is capped at 50.
- **Emergency alerts:** only roles with `emergency:create` (Principal, Super Admin) can create them, and priority is forced to `emergency`.

## 5. Testing

```powershell
cd backend
npm test
```

| Test file | Phase 3 coverage |
|---|---|
| `announcements.test.js` | **Create** (timezone, audit, defaults, static/scroll animation, HTML stripping, role limits, emergency rules, department screen rules, duplicates). **Invalid data** (15 cases plus `$operator` injection). **Update draft** (owner, merge, revision). **Unauthorized update** (other staff 404, principal 403 `NOT_OWNER`, viewer and operator 403, status/owner injection 400). **Delete draft** (owner soft delete; unauthorized 404/403). **Submit** (incomplete 400, success → PENDING + ApprovalLog + notifications, locked after submit, past end time, rejected → edit → resubmit). **Search, filters, sort, pagination**, visibility per role, stats. **Expired** (job and on-read expiry, drafts untouched, simulator excludes expired and future content). **History** and **assignable screens**. |
| `announcementPolicy.test.js` | Every role × every status × owner/non-owner for create, view, edit, delete, submit, approve and publish flags; the error returned for each refusal (404/403/409); screen targeting; submission requirements; animation rules. No database needed. |
| `utils.test.js` | Timezone conversion (IST, DST, impossible dates) and sanitising |
| All Phase 1 and 2 test files | Still run; updated for the new status and field names |

### Expected result

```
# tests 224
# suites 40
# pass 224
# fail 0
```

Those totals are counted from the test files: 10 files, 40 `describe` blocks, and 224 test cases including generated cases. The suite takes about 1–2 minutes, mostly because bcrypt is deliberately slow.

**What has actually run so far:** my workspace has no MongoDB and can't install npm packages, so I ran everything that needs neither: **63 of 63 pass** (`announcementPolicy`, `permissions`, `scheduleOverlap`, `utils`). These include every announcement creation and permission rule. To prove those tests can catch real mistakes, I planted six permission bugs one at a time, and each was caught:
- staff editing others' drafts
- staff creating emergency alerts
- pending items staying editable
- viewers seeing approved items
- the department screen check being skipped
- operators getting approve rights

The frontend compiles: all 39 modules bundle without errors. The database-backed suites (161 tests) still need your machine.

### End-to-end script

`verify-phase3.ps1` (project root) signs in as the demo staff, principal, operator and viewer accounts, then checks:
- which screens staff may target
- create, duplicate, invalid data, emergency and screen restrictions, and status injection
- updates by the owner and by unauthorized roles
- search, filters and pagination
- submit: incomplete, expired window, success, and locked after submit
- visibility per role
- delete and history

It ends with `ALL PHASE 3 CHECKS PASSED` and leaves one PENDING announcement for Phase 4 testing.

## 6. Expected UI (what you should see)

**Announcements dashboard** (`/announcements`)
- Title bar with **History** and **+ New** buttons. *New* appears only for roles that can create.
- A row of status chips with live counts, e.g. *All (12) · Draft (3) · Pending (2) · Approved (1) · Rejected (0) · Scheduled (0) · Published (4) · Expired (2)*. It scrolls sideways on phones; tap a chip to filter.
- Search box, category dropdown and sort dropdown (Newest, Oldest, Start date, Recently updated, Title A–Z). An *Only my announcements* checkbox appears for staff. Filters are kept in the URL.
- Cards with status/category/priority badges, title, two-line message, schedule (IST), target screens, author and "updated 5 min ago". Emergency cards have a red outline.
- Loading spinner, empty state ("No announcements yet" / "No announcements match these filters"), and an error card with *Try again*. Pagination at the bottom.

**Create and edit announcement** (`/announcements/new`, `/announcements/:id/edit`)
- **Content:** title (character counter), message shown on the LED, optional notes for approvers, category (*Emergency* listed only for Principal/Super Admin), priority (locked for emergencies).
- **Target LED screens:** checkbox cards showing only screens you may target, with building, resolution and "demo (simulated)".
- **Schedule:** start and end date-time pickers in college time (Asia/Kolkata), defaulting to an hour from now and 25 hours from now.
- **Display:** scrolling/static choice, colour pickers with hex fields, font-size slider, display duration in seconds, and scroll speed (or fade/blink for static).
- **LED preview** (right column on desktop, below the form on phones): a black dot-matrix panel showing the message live, scrolling or static, in the chosen colours and font size. A purple **SIMULATED PREVIEW** badge, a "Preview on" screen selector, a yellow bar that fills over the display duration, and a warning if the font is taller than the panel. The caption says it is a browser simulation, not a physical LED screen.
- **Save draft** and **Save & submit** buttons, sticky at the bottom on phones. Field errors appear under each input, with a red banner on top. A green toast confirms "Draft saved" or "Submitted for approval".

**Announcement details** (`/announcements/:id`)
- Badges, title, author, revision. **Edit / Submit for approval / Delete** appear only when the server's `actions` allow them. Delete asks for confirmation.
- Banners for *Pending* ("Waiting for the Principal's review…"), *Approved* ("eligible for publishing…") and *Rejected* (shows the reason).
- LED preview on the actual target screens' sizes, the message, a details list (start, end, timezone, screens, display, colour swatches, created, last edited by, submitted), and a **History** timeline. Navy dots mark workflow events, grey dots mark edits.

**Announcement history** (`/announcements/history`)
- A paginated feed, e.g. "Demo Staff Member (Faculty / Staff) **submitted for approval** · *Mid-semester exams* · 3 min ago". Each entry links to its announcement. Staff see only their own announcements' activity plus published ones; Principal and Super Admin see everything.

**Per role**
- **Staff:** create, edit and delete own drafts, submit.
- **Principal:** sees everything, *Approve* is flagged for Phase 4, can create emergency alerts only.
- **LED Operator:** sees approved and published only, no *New* button.
- **Viewer:** published only, read-only.

## 7. Phase 3 checklist

- [ ] `npm run migrate:phase3` succeeds
- [ ] `npm test` → 224 passed, 0 failed
- [ ] `verify-phase3.ps1` → `ALL PHASE 3 CHECKS PASSED`
- [ ] UI: create a draft on a phone and on desktop; the preview updates live; Save draft → toast → details page
- [ ] UI: Save & submit → status Pending, Edit/Delete disappear
- [ ] UI: as viewer, only published items show, with no New button
- [ ] Phases 1–2 still work: sign-in, users, dashboard, screens, simulator

**Next: Phase 4, approval workflow** (Principal approve/reject with reasons). Waiting for your confirmation.
````

### `docs/API.md`

**Purpose:** UPDATED. Announcements API (workflow, visibility, fields, endpoints, errors).

````markdown
# API Reference (Phases 1–3)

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
| announcements:approve | ✔ | ✔ | | | |
| announcements:publish | ✔ | | | ✔ | |
| emergency:create, emergency:authorize | ✔ | ✔ | | | |

Phase 3 uses the create, edit, submit and read permissions. The approve, publish and emergency-authorize endpoints arrive in Phases 4–8, and their permission rules are already tested through the real middleware.
````
