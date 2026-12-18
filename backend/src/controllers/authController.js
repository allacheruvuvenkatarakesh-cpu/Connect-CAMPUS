import bcrypt from 'bcryptjs';
import { env } from '../config/env.js';
import { BCRYPT_ROUNDS, User } from '../models/User.js';
import { Department } from '../models/index.js';
import { emailDomainAllowed } from '../services/signupPolicy.js';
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

// GET /api/auth/signup-config  (public: what the sign-up form needs)
export async function signupConfig(_req, res) {
  if (!env.signup.enabled) return ok(res, { enabled: false, domains: [], departments: [] });
  const departments = await Department.find({ isActive: true }).select('name code').sort({ code: 1 }).lean();
  return ok(res, { enabled: true, domains: env.signup.domains, departments: departments.map((d) => ({ _id: d._id, name: d.name, code: d.code })) });
}

// POST /api/auth/signup  — student self sign-up with a college email address
export async function register(req, res) {
  if (!env.signup.enabled) throw new ApiError(403, 'SIGNUP_DISABLED', 'Sign-up is not available. Ask the college office for an account.');
  const { name, email, password, department } = req.body;
  if (!emailDomainAllowed(email, env.signup.domains)) {
    await recordAudit(req, { action: 'auth.register', entityType: 'User', outcome: 'denied', message: 'Email domain not allowed', metadata: { domain: email.split('@')[1] } });
    throw new ApiError(400, 'EMAIL_DOMAIN_NOT_ALLOWED', `Use your college email address (${env.signup.domains.map((d) => `@${d}`).join(' or ')})`, [
      { field: 'email', message: `Use your college email address (${env.signup.domains.map((d) => `@${d}`).join(' or ')})` },
    ]);
  }
  const problems = checkPassword(password, { email, name });
  if (problems.length) throw new ApiError(400, 'WEAK_PASSWORD', 'Password does not meet the requirements', problems.map((m) => ({ field: 'password', message: m })));
  let dept = null;
  if (department) {
    dept = await Department.findOne({ _id: department, isActive: true }).select('_id campus').lean();
    if (!dept) throw ApiError.badRequest('Department not found', [{ field: 'department', message: 'Department not found' }]);
  }
  if (await User.exists({ email })) {
    throw new ApiError(409, 'EMAIL_TAKEN', 'An account with this email already exists. Sign in, or ask the college office to reset your password.', [
      { field: 'email', message: 'An account with this email already exists' },
    ]);
  }
  let user;
  try {
    user = await User.create({
      name,
      email,
      passwordHash: await User.hashPassword(password),
      role: 'student', // never taken from the request
      department: dept?._id ?? null,
      campus: dept?.campus ?? null,
      isActive: true,
      mustChangePassword: false,
      lastLoginAt: new Date(),
    });
  } catch (err) {
    if (err?.code === 11000) throw new ApiError(409, 'EMAIL_TAKEN', 'An account with this email already exists.');
    throw err;
  }
  await recordAudit(req, { action: 'auth.register', entityType: 'User', entityId: user._id, actor: user._id, message: `Student signed up (${email})`, metadata: { role: 'student', department: dept?._id ?? null } });
  const { token } = await issueRefreshToken(user, { ip: req.ip, userAgent: req.get('user-agent') });
  return res.status(201).json({ success: true, data: await buildSession(req, res, user, { refreshToken: token }) });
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
