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
