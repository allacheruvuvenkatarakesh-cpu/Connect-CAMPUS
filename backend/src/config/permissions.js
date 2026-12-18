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
