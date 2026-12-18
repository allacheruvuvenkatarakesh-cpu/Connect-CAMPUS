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
