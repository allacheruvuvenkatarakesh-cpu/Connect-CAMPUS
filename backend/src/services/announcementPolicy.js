/**
 * Pure announcement access rules — no database, no I/O.
 * Kept separate from announcementService.js so every permission decision can be unit-tested
 * in isolation (see tests/announcementPolicy.test.js).
 */
import { ANNOUNCEMENT_STATUS as S, APPROVED_OR_LATER, EDITABLE_STATUSES, ROLES, STUDENT_ROLES } from '../config/constants.js';
import { PERMISSIONS as P, hasPermission, hasUserPermission } from '../config/permissions.js';
import { ApiError } from '../utils/ApiError.js';

export const MAX_WINDOW_DAYS = 366;

const idOf = (v) => String(v?._id ?? v);

/** Phase 10: students never see announcements whose audience is "staff". */
export function isStudentRole(role) {
  return STUDENT_ROLES.includes(role);
}

/** MongoDB filter of announcements the user may see. */
export function visibilityFilter(user) {
  const { role } = user;
  if (hasPermission(role, P.ANN_READ_ALL)) return {};
  const or = [];
  if (hasPermission(role, P.ANN_READ_OWN) || hasPermission(role, P.EMERGENCY_CREATE)) or.push({ createdBy: user.id });
  if (hasPermission(role, P.ANN_READ_APPROVED)) or.push({ status: { $in: APPROVED_OR_LATER } });
  // Phase 10: HOD reviews every announcement of their own department (read-only).
  if (hasPermission(role, P.ANN_READ_DEPARTMENT) && user.department) or.push({ department: user.department });
  if (hasPermission(role, P.ANN_READ_PUBLISHED)) {
    or.push(isStudentRole(role) ? { status: S.PUBLISHED, audience: { $ne: 'staff' } } : { status: S.PUBLISHED });
  }
  return or.length ? { $or: or } : { _id: null };
}

/** Same rule as visibilityFilter, evaluated on one document. */
export function canView(user, ann) {
  const { role } = user;
  if (hasPermission(role, P.ANN_READ_ALL)) return true;
  if ((hasPermission(role, P.ANN_READ_OWN) || hasPermission(role, P.EMERGENCY_CREATE)) && idOf(ann.createdBy) === idOf(user.id)) return true;
  if (hasPermission(role, P.ANN_READ_APPROVED) && APPROVED_OR_LATER.includes(ann.status)) return true;
  if (hasPermission(role, P.ANN_READ_DEPARTMENT) && user.department && ann.department && idOf(ann.department) === idOf(user.department)) return true;
  if (!hasPermission(role, P.ANN_READ_PUBLISHED) || ann.status !== S.PUBLISHED) return false;
  return !(isStudentRole(role) && ann.audience === 'staff');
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
    // Phase 4: approval rules (self-approval, explicit Super Admin authorisation, expiry).
    canApprove: approvalDenial(user, ann) === null,
    canReject: approvalDenial(user, ann) === null,
    // Publishing endpoint arrives in Phase 5; the rule is enforced here already.
    canPublish: publishDenial(user, ann) === null,
  };
}

// ------------------------------------------------------------------ Phase 4: approval

/** Principal always; Super Admin only with explicit authorisation (User.canApproveAnnouncements). */
export function canUserApprove(user) {
  return hasUserPermission(user, P.ANN_APPROVE);
}

/**
 * Why this user may NOT approve/reject this announcement, or null if they may.
 *  - 403 NOT_AUTHORIZED_APPROVER   role/authorisation missing (staff, operator, viewer, unauthorised Super Admin)
 *  - 404 NOT_FOUND                 no such announcement
 *  - 409 NOT_PENDING               only PENDING items can be reviewed
 *  - 403 SELF_APPROVAL_FORBIDDEN   nobody reviews their own announcement — except a Principal
 *                                  authorising their own EMERGENCY alert (they are the authority)
 *  - 403 EMERGENCY_AUTH_REQUIRED   emergency alerts need emergency:authorize
 *  - 409 EXPIRED                   the end time has already passed
 */
export function approvalDenial(user, ann, now = new Date()) {
  if (!canUserApprove(user)) {
    return new ApiError(403, 'NOT_AUTHORIZED_APPROVER', 'Only the Principal or an authorised Super Admin can review announcements');
  }
  if (!ann) return ApiError.notFound('Announcement not found');
  if (ann.status !== S.PENDING) {
    return new ApiError(409, 'NOT_PENDING', `This announcement is ${ann.status}; only pending announcements can be reviewed`);
  }
  const isOwner = idOf(ann.createdBy) === idOf(user.id);
  if (isOwner && !(ann.isEmergency && user.role === ROLES.PRINCIPAL)) {
    return new ApiError(403, 'SELF_APPROVAL_FORBIDDEN', 'You cannot review your own announcement');
  }
  if (ann.isEmergency && !hasUserPermission(user, P.EMERGENCY_AUTHORIZE)) {
    return new ApiError(403, 'EMERGENCY_AUTH_REQUIRED', 'You are not authorised to approve emergency alerts');
  }
  if (ann.endAt && new Date(ann.endAt) <= now) {
    return new ApiError(409, 'EXPIRED', 'The display window has already ended; this announcement can no longer be approved');
  }
  return null;
}

/**
 * Why this user may NOT publish this announcement, or null if they may.
 * Operators (and Super Admin) publish ONLY announcements with a recorded approval.
 * Rejected, draft, pending and expired content is refused.
 */
export function publishDenial(user, ann, now = new Date()) {
  if (!hasUserPermission(user, P.ANN_PUBLISH)) {
    return new ApiError(403, 'FORBIDDEN', 'Only LED Operators can publish announcements');
  }
  if (!ann) return ApiError.notFound('Announcement not found');
  if (ann.status === S.REJECTED) {
    return new ApiError(409, 'REJECTED_NOT_PUBLISHABLE', 'Rejected announcements cannot be published');
  }
  if (!APPROVED_OR_LATER.includes(ann.status) || !ann.approvedAt || !ann.approvedBy) {
    return new ApiError(409, 'NOT_APPROVED', 'Only approved announcements can be published');
  }
  if (ann.endAt && new Date(ann.endAt) <= now) {
    return new ApiError(409, 'EXPIRED', 'The display window has already ended');
  }
  return null;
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
  // Phase 7: AI-written text (and its translations) must be reviewed by a person first.
  if (ann.generatedByAI && !ann.aiGenerationMetadata?.humanVerifiedAt) {
    problems.push({ field: 'aiReview', message: 'Confirm that you reviewed the AI-generated text and translations before submitting' });
  }
  return problems;
}
