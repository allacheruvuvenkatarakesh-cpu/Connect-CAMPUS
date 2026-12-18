import { ANNOUNCEMENT_STATUS as S, EXPIRABLE_STATUSES } from '../config/constants.js';
import { env } from '../config/env.js';
import { PERMISSIONS as P, hasPermission } from '../config/permissions.js';
import { Announcement, ApprovalLog, AuditLog, Department, Screen } from '../models/index.js';
import { computeContentHash } from '../models/Announcement.js';
import { ApiError } from '../utils/ApiError.js';
import { parseDateInput } from '../utils/datetime.js';
import { escapeRegex } from '../utils/sanitize.js';
import { assertAttachableMedia, signMediaUrl } from './mediaService.js';
import {
  assertCategoryAllowed,
  basicSubmissionProblems,
  canView,
  changeDenial,
  computeActions,
  normaliseAnimation,
  unassignableScreens,
  visibilityFilter,
} from './announcementPolicy.js';
import { emitToUsers } from '../socket/index.js';
import { recordAudit } from './auditService.js';
import { approverIds, notifyUsers } from './notificationService.js';

// Re-exported so existing imports keep working.
export { canView, computeActions, visibilityFilter };

const PEOPLE = 'name email role';
const DETAIL_POPULATE = [
  { path: 'createdBy', select: PEOPLE },
  { path: 'lastEditedBy', select: PEOPLE },
  { path: 'approvedBy', select: PEOPLE },
  { path: 'rejectedBy', select: PEOPLE },
  { path: 'publishedBy', select: PEOPLE },
  { path: 'department', select: 'name code' },
  { path: 'targetScreens', select: 'name code slug screenType building location dimensions integrationMode isDemo isActive displayStatus' },
  { path: 'targetDepartments', select: 'name code' }, // Phase 8
  { path: 'erpSource.connection', select: 'name mode' }, // Phase 8
];
const LIST_POPULATE = [
  { path: 'createdBy', select: PEOPLE },
  { path: 'targetScreens', select: 'name code dimensions' },
];
const ACTIVE_FOR_DUPLICATES = [S.DRAFT, S.PENDING, S.APPROVED, S.SCHEDULED, S.PUBLISHED];


// ------------------------------------------------------------------ visibility & actions

export function toDTO(ann, user) {
  const obj = typeof ann.toObject === 'function' ? ann.toObject() : { ...ann };
  delete obj.contentHash;
  delete obj.__v;
  // Phase 5: short-lived signed URL so the browser can show the image/video.
  if (obj.content?.media) {
    obj.content = { ...obj.content, mediaUrl: signMediaUrl(obj.content.media?._id ?? obj.content.media) };
  }
  return { ...obj, actions: computeActions(user, obj) };
}

// ------------------------------------------------------------------ helpers

function fieldError(code, status, field, message) {
  return new ApiError(status, code, message, [{ field, message }]);
}

/** Convert API date strings (wall clock in the college timezone, or ISO with offset) to Dates. */
function resolveDates(body, timeZone) {
  const out = {};
  for (const key of ['startAt', 'endAt']) {
    if (body[key] === undefined) continue;
    if (body[key] === null) {
      out[key] = null;
      continue;
    }
    const d = parseDateInput(body[key], timeZone);
    if (!d) throw fieldError('VALIDATION_ERROR', 400, key, 'This date and time does not exist');
    out[key] = d;
  }
  return out;
}

/** Throws unless every screen exists, is active and may be targeted by this user. */
export async function assertScreensAssignable(user, screenIds) {
  if (!screenIds?.length) return [];
  const screens = await Screen.find({ _id: { $in: screenIds }, isActive: true }).select('name departments').lean();
  if (screens.length !== screenIds.length) {
    throw fieldError('VALIDATION_ERROR', 400, 'targetScreens', 'One or more selected screens do not exist or are inactive');
  }
  const notAllowed = unassignableScreens(user, screens);
  if (notAllowed.length) {
    throw fieldError(
      'SCREEN_NOT_ASSIGNABLE',
      403,
      'targetScreens',
      `You can only target screens assigned to your department. Not allowed: ${notAllowed.map((s) => s.name).join(', ')}`,
    );
  }
  return screens;
}

async function assertNotDuplicate(user, data, excludeId = null) {
  const hash = computeContentHash(data);
  const dup = await Announcement.findOne({
    createdBy: user.id,
    contentHash: hash,
    status: { $in: ACTIVE_FOR_DUPLICATES },
    ...(excludeId ? { _id: { $ne: excludeId } } : {}),
  })
    .select('_id title status')
    .lean();
  if (dup) {
    throw new ApiError(409, 'DUPLICATE_ANNOUNCEMENT', `You already have an announcement with the same title and message ("${dup.title}", ${dup.status})`, [
      { field: 'title', message: 'Duplicate of an existing announcement', id: String(dup._id) },
    ]);
  }
}

/** Load an announcement the user is about to change; enforces visibility, ownership and status. */
async function loadForChange(user, id, action) {
  const ann = await Announcement.findById(id);
  const denial = changeDenial(user, ann, action);
  if (denial) throw denial;
  return ann;
}

export async function loadDetailed(id) {
  return Announcement.findById(id).populate(DETAIL_POPULATE);
}

// ------------------------------------------------------------------ expiry

/**
 * Mark pending/approved/scheduled/published announcements whose end time has passed as EXPIRED.
 * Called by the background job and before reads, so lists are always current.
 */
export async function expireDueAnnouncements(now = new Date()) {
  const due = await Announcement.find({ status: { $in: EXPIRABLE_STATUSES }, endAt: { $ne: null, $lte: now } })
    .select('_id title status')
    .lean();
  if (!due.length) return 0;
  const res = await Announcement.updateMany(
    { _id: { $in: due.map((d) => d._id) }, status: { $in: EXPIRABLE_STATUSES } },
    { $set: { status: S.EXPIRED, expiredAt: now } },
  );
  await AuditLog.insertMany(
    due.map((d) => ({
      actor: null,
      actorRole: 'system',
      action: 'announcement.expire',
      entityType: 'Announcement',
      entityId: d._id,
      message: `"${d.title}" expired (was ${d.status})`,
      metadata: { fromStatus: d.status },
    })),
  );
  return res.modifiedCount;
}

// ------------------------------------------------------------------ Phase 7: AI assistant fields

const toVersion = (v) => (v ? { title: v.title || '', description: v.description || '', text: v.displayText ?? v.text ?? '' } : null);
const CONTENT_KEYS = ['title', 'description', 'content', 'languageVersions', 'primaryLanguage'];

/** Map the AI fields of a create/update body onto the announcement (never touches status). */
function applyAiFields(target, body, user, { isNew }) {
  if (body.originalText !== undefined) target.originalText = body.originalText;
  if (body.primaryLanguage !== undefined) target.primaryLanguage = body.primaryLanguage;
  if (body.languageVersions !== undefined) {
    target.languageVersions = {
      en: body.languageVersions.en === undefined ? (target.languageVersions?.en ?? null) : toVersion(body.languageVersions.en),
      te: body.languageVersions.te === undefined ? (target.languageVersions?.te ?? null) : toVersion(body.languageVersions.te),
    };
  }
  if (body.generatedByAI !== undefined && (isNew || body.generatedByAI)) target.generatedByAI = body.generatedByAI;
  if (!target.generatedByAI) return;

  const current = target.aiGenerationMetadata?.toObject ? target.aiGenerationMetadata.toObject() : target.aiGenerationMetadata || {};
  const meta = { ...current };
  if (body.aiGeneration) Object.assign(meta, body.aiGeneration, { generatedAt: new Date() });
  if (isNew && !meta.generatedAt) meta.generatedAt = new Date();
  const contentChanged = !isNew && CONTENT_KEYS.some((k) => body[k] !== undefined);
  if (body.aiReviewConfirmed === true) {
    meta.humanVerifiedAt = new Date();
    meta.humanVerifiedBy = user.id;
  } else if (contentChanged || body.aiReviewConfirmed === false) {
    // Any edit after the review needs a new review.
    meta.humanVerifiedAt = null;
    meta.humanVerifiedBy = null;
  }
  if (contentChanged) meta.editedAfterGeneration = true;
  target.aiGenerationMetadata = meta;
}

// ------------------------------------------------------------------ CRUD

/**
 * @param {object} [internal] server-only fields that no request body may set:
 *   erpSource — Phase 8 provenance of a draft made from an ERP record.
 */
export async function createAnnouncement(user, body, req, internal = {}) {
  assertCategoryAllowed(user, body.category);
  const tz = env.collegeTimezone;
  const dates = resolveDates(body, tz);
  if (dates.startAt && dates.endAt && dates.endAt <= dates.startAt) {
    throw fieldError('VALIDATION_ERROR', 400, 'endAt', 'End time must be after the start time');
  }
  await assertScreensAssignable(user, body.targetScreens);

  const contentType = body.contentType || 'scrolling_text';
  if (contentType === 'image' || contentType === 'video') await assertAttachableMedia(user, body.content.media, contentType);
  const data = {
    title: body.title,
    description: body.description || '',
    category: body.category,
    priority: body.category === 'emergency' ? 'emergency' : body.priority || 'normal',
    contentType,
    content: { text: body.content.text || '', media: body.content.media || null },
    template: body.template || (body.category === 'emergency' ? 'emergency_alert' : 'none'),
    displaySettings: { ...body.displaySettings, animation: normaliseAnimation(contentType, body.displaySettings?.animation) },
    targetScreens: body.targetScreens,
    startAt: dates.startAt ?? null,
    endAt: dates.endAt ?? null,
    timezone: tz,
    status: S.DRAFT,
    createdBy: user.id,
    lastEditedBy: user.id,
    department: user.department || null,
    campus: user.campus || null,
  };
  applyAiFields(data, body, user, { isNew: true });
  await assertDepartmentsExist(body.targetDepartments);
  applyTargeting(data, body);
  if (internal.erpSource) data.erpSource = internal.erpSource;
  await assertNotDuplicate(user, data);

  const ann = await Announcement.create(data);
  await recordAudit(req, {
    action: 'announcement.create',
    entityType: 'Announcement',
    entityId: ann._id,
    message: `Created draft "${ann.title}"${ann.generatedByAI ? ' (AI-assisted)' : ''}`,
    metadata: {
      category: ann.category,
      status: ann.status,
      generatedByAI: ann.generatedByAI,
      aiReviewed: Boolean(ann.aiGenerationMetadata?.humanVerifiedAt),
      ...(ann.erpSource ? { erpRecord: String(ann.erpSource.record), erpType: ann.erpSource.type, erpMock: ann.erpSource.mock } : {}),
    },
  });
  return toDTO(await loadDetailed(ann._id), user);
}

async function assertDepartmentsExist(ids) {
  if (!ids?.length) return;
  const found = await Department.countDocuments({ _id: { $in: ids } });
  if (found !== ids.length) throw fieldError('VALIDATION_ERROR', 400, 'targetDepartments', 'One or more departments do not exist');
}

/** Phase 8: audience and department targeting. */
function applyTargeting(target, body) {
  if (body.audience !== undefined) target.audience = body.audience;
  if (body.targetDepartments !== undefined) target.targetDepartments = body.targetDepartments;
}

export async function updateAnnouncement(user, id, body, req) {
  const ann = await loadForChange(user, id, 'edit');
  const fromStatus = ann.status;

  if (body.category !== undefined && body.category !== ann.category) {
    assertCategoryAllowed(user, body.category);
    if (body.category !== 'emergency' && ann.isEmergency) {
      ann.isEmergency = false;
      if (body.priority === undefined) ann.priority = 'high';
    }
    ann.category = body.category;
  }
  for (const key of ['title', 'description', 'priority', 'contentType', 'template']) {
    if (body[key] !== undefined) ann[key] = body[key];
  }
  if (body.content) {
    if (body.content.text !== undefined) ann.content.text = body.content.text;
    if (body.content.media !== undefined) ann.content.media = body.content.media;
  }
  if (ann.contentType === 'image' || ann.contentType === 'video') {
    if (!ann.content.media) {
      throw new ApiError(400, 'VALIDATION_ERROR', `Upload a ${ann.contentType} first`, [{ field: 'content.media', message: `Upload a ${ann.contentType} first` }]);
    }
    if (body.content?.media !== undefined || body.contentType !== undefined) {
      await assertAttachableMedia(user, ann.content.media, ann.contentType);
    }
  } else if (body.contentType !== undefined) {
    ann.content.media = null; // switched back to text
  }
  if (body.targetScreens !== undefined) {
    await assertScreensAssignable(user, body.targetScreens);
    ann.targetScreens = body.targetScreens;
  }
  const dates = resolveDates(body, ann.timezone || env.collegeTimezone);
  Object.assign(ann, dates);

  if (body.displaySettings || body.contentType) {
    const current = ann.displaySettings?.toObject ? ann.displaySettings.toObject() : { ...ann.displaySettings };
    const merged = { ...current, ...(body.displaySettings || {}) };
    merged.animation = normaliseAnimation(ann.contentType, merged.animation);
    ann.displaySettings = merged;
  }

  applyAiFields(ann, body, user, { isNew: false });
  await assertDepartmentsExist(body.targetDepartments);
  applyTargeting(ann, body);

  // Editing a rejected announcement turns it back into a draft (the reason stays visible until resubmission).
  if (ann.status === S.REJECTED) ann.status = S.DRAFT;
  ann.lastEditedBy = user.id;
  ann.revision = (ann.revision || 1) + 1;

  await assertNotDuplicate(user, ann, ann._id);
  await ann.save();
  await recordAudit(req, {
    action: 'announcement.update',
    entityType: 'Announcement',
    entityId: ann._id,
    message: fromStatus === S.REJECTED ? `Edited rejected "${ann.title}" (now draft)` : `Edited "${ann.title}"`,
    metadata: { fields: Object.keys(body), fromStatus, toStatus: ann.status, revision: ann.revision },
  });
  return toDTO(await loadDetailed(ann._id), user);
}

export async function deleteAnnouncement(user, id, req) {
  const ann = await loadForChange(user, id, 'delete');
  await ann.softDelete(user.id);
  await recordAudit(req, {
    action: 'announcement.delete',
    entityType: 'Announcement',
    entityId: ann._id,
    message: `Deleted ${ann.status} "${ann.title}"`,
  });
  return { deleted: true, id: ann._id };
}

/** Problems that prevent submission, as [{ field, message }]. Empty = ready. */
export async function validateForSubmission(user, ann, now = new Date()) {
  const problems = basicSubmissionProblems(ann, now);
  if (ann.targetScreens?.length) {
    try {
      await assertScreensAssignable(user, ann.targetScreens.map((v) => String(v?._id ?? v)));
    } catch (err) {
      problems.push(...(err.details || [{ field: 'targetScreens', message: err.message }]));
    }
  }
  return problems;
}

export async function submitAnnouncement(user, id, req) {
  const ann = await loadForChange(user, id, 'submit');
  const problems = await validateForSubmission(user, ann);
  if (problems.length) {
    throw new ApiError(400, 'SUBMISSION_INCOMPLETE', 'Complete the highlighted fields before submitting', problems);
  }

  const fromStatus = ann.status;
  // Editing a rejected announcement turns it back into a draft, so check rejectedAt too.
  const wasRejected = fromStatus === S.REJECTED || Boolean(ann.rejectedAt);
  ann.status = S.PENDING;
  ann.submittedAt = new Date();
  ann.rejectedBy = null;
  ann.rejectedAt = null;
  ann.rejectionReason = '';
  ann.lastEditedBy = user.id;
  await ann.save();

  await ApprovalLog.create({
    announcement: ann._id,
    announcementTitle: ann.title,
    submittedBy: ann.createdBy,
    action: wasRejected ? 'resubmitted' : 'submitted',
    actor: user.id,
    actorRole: user.role,
    fromStatus,
    toStatus: S.PENDING,
    revision: ann.revision,
  });

  // Tell everyone who can approve (Principal, authorised Super Admins) — except the submitter.
  const approvers = await approverIds({ exclude: user.id });
  await notifyUsers(approvers, {
    type: 'announcement_submitted',
    title: ann.isEmergency ? 'Emergency alert awaiting authorisation' : 'Announcement awaiting approval',
    message: `"${ann.title}" was submitted by ${user.name}`,
    link: `/approvals/${ann._id}`,
    entityType: 'Announcement',
    entityId: ann._id,
  });
  emitToUsers(approvers, 'announcement:submitted', { id: String(ann._id), title: ann.title, status: ann.status, isEmergency: ann.isEmergency });

  await recordAudit(req, {
    action: 'announcement.submit',
    entityType: 'Announcement',
    entityId: ann._id,
    message: `Submitted "${ann.title}" for approval`,
    metadata: { fromStatus, toStatus: S.PENDING, notified: approvers.length },
  });
  return toDTO(await loadDetailed(ann._id), user);
}

// ------------------------------------------------------------------ queries

const SORTS = {
  newest: { createdAt: -1, _id: -1 },
  oldest: { createdAt: 1, _id: 1 },
  start_asc: { startAt: 1, createdAt: -1 },
  start_desc: { startAt: -1, createdAt: -1 },
  updated: { updatedAt: -1, _id: -1 },
  title: { title: 1, _id: 1 },
};

export async function listAnnouncements(user, q) {
  await expireDueAnnouncements();
  const and = [visibilityFilter(user)];
  if (q.category) and.push({ category: q.category });
  if (q.priority) and.push({ priority: q.priority });
  if (q.status?.length) and.push({ status: { $in: q.status } });
  if (q.mine === 'true') and.push({ createdBy: user.id });
  if (q.department === 'mine') and.push(user.department ? { department: user.department } : { _id: null }); // Phase 10
  if (q.search) {
    const rx = new RegExp(escapeRegex(q.search), 'i');
    and.push({ $or: [{ title: rx }, { description: rx }, { 'content.text': rx }] });
  }
  const filter = { $and: and };
  const skip = (q.page - 1) * q.limit;

  const [items, total] = await Promise.all([
    Announcement.find(filter).populate(LIST_POPULATE).sort(SORTS[q.sort]).skip(skip).limit(q.limit),
    Announcement.countDocuments(filter),
  ]);
  return {
    items: items.map((a) => toDTO(a, user)),
    meta: { page: q.page, limit: q.limit, total, totalPages: Math.max(1, Math.ceil(total / q.limit)) },
  };
}

export async function getAnnouncement(user, id) {
  await expireDueAnnouncements();
  const ann = await loadDetailed(id);
  if (!ann || !canView(user, ann)) throw ApiError.notFound('Announcement not found');
  return toDTO(ann, user);
}

/** Counts per status within what the user can see (for the dashboard chips). */
export async function announcementStats(user) {
  await expireDueAnnouncements();
  const rows = await Announcement.aggregate([
    { $match: { $and: [visibilityFilter(user), { isDeleted: { $ne: true } }] } },
    { $group: { _id: '$status', count: { $sum: 1 } } },
  ]);
  const byStatus = Object.fromEntries(Object.values(S).map((s) => [s, 0]));
  for (const r of rows) byStatus[r._id] = r.count;
  return { total: rows.reduce((n, r) => n + r.count, 0), byStatus };
}

function historyEntry(e, kind) {
  return {
    id: e._id,
    kind,
    at: e.createdAt,
    action: e.action,
    message: e.message || '',
    actor: e.actor ? { name: e.actor.name, role: e.actor.role } : { name: 'System', role: 'system' },
    fromStatus: e.fromStatus || e.metadata?.fromStatus || null,
    toStatus: e.toStatus || e.metadata?.toStatus || null,
    reason: e.reason || '',
  };
}

/** Timeline for one announcement: workflow (ApprovalLog) + edits (AuditLog). */
export async function announcementHistory(user, id) {
  const ann = await Announcement.findById(id).select('createdBy status').lean();
  if (!ann || !canView(user, ann)) throw ApiError.notFound('Announcement not found');
  const [approvals, audits] = await Promise.all([
    ApprovalLog.find({ announcement: id }).populate({ path: 'actor', select: 'name role' }).lean(),
    AuditLog.find({ entityType: 'Announcement', entityId: id }).populate({ path: 'actor', select: 'name role' }).lean(),
  ]);
  return [...approvals.map((e) => historyEntry(e, 'workflow')), ...audits.map((e) => historyEntry(e, 'audit'))].sort(
    (a, b) => new Date(b.at) - new Date(a.at),
  );
}

/** Activity feed across all announcements the user can see (including their deleted drafts). */
export async function announcementActivity(user, { page, limit }) {
  const filter = { entityType: 'Announcement' };
  let titles = new Map();
  if (!hasPermission(user.role, P.ANN_READ_ALL)) {
    const visible = await Announcement.find(visibilityFilter(user)).setOptions({ withDeleted: true }).select('_id title').limit(5000).lean();
    filter.entityId = { $in: visible.map((a) => a._id) };
    titles = new Map(visible.map((a) => [String(a._id), a.title]));
  }
  const [items, total] = await Promise.all([
    AuditLog.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).populate({ path: 'actor', select: 'name role' }).lean(),
    AuditLog.countDocuments(filter),
  ]);
  if (!titles.size && items.length) {
    const anns = await Announcement.find({ _id: { $in: items.map((i) => i.entityId) } }).setOptions({ withDeleted: true }).select('_id title').lean();
    titles = new Map(anns.map((a) => [String(a._id), a.title]));
  }
  return {
    items: items.map((e) => ({ ...historyEntry(e, 'audit'), announcementId: e.entityId, announcementTitle: titles.get(String(e.entityId)) || '(removed)' })),
    meta: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
  };
}
