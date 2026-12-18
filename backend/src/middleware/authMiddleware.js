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
    tokenVersion: user.tokenVersion ?? 0, // Phase 10: push devices are tied to the session generation
  };

  const path = req.originalUrl.split('?')[0].replace(/\/$/, '');
  if (user.mustChangePassword && !PASSWORD_CHANGE_ALLOWED.has(path)) {
    throw new ApiError(403, 'PASSWORD_CHANGE_REQUIRED', 'You must change your password before continuing');
  }

  return next();
}
