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
