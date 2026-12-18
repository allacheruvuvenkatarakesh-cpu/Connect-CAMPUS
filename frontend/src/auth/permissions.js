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
