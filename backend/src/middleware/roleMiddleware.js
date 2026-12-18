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
