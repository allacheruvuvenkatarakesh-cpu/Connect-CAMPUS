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
