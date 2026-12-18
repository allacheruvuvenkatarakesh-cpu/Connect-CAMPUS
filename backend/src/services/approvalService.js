import { ANNOUNCEMENT_STATUS as S } from '../config/constants.js';
import { Announcement, ApprovalLog } from '../models/index.js';
import { emitToRole, emitToUsers } from '../socket/index.js';
import { ApiError } from '../utils/ApiError.js';
import { env } from '../config/env.js';
import { parseDateInput } from '../utils/datetime.js';
import { escapeRegex } from '../utils/sanitize.js';
import { approvalDenial } from './announcementPolicy.js';
import { expireDueAnnouncements, loadDetailed, toDTO } from './announcementService.js';
import { recordAudit } from './auditService.js';
import { approverIds, notifyUsers, operatorIds } from './notificationService.js';

const PEOPLE = 'name email role';
const LIST_POPULATE = [
  { path: 'createdBy', select: PEOPLE },
  { path: 'targetScreens', select: 'name code dimensions building location' },
];

function logDTO(l) {
  const author = l.submittedBy || l.announcement?.createdBy || null;
  return {
    _id: l._id,
    announcementId: l.announcement?._id ?? l.announcement,
    announcementTitle: l.announcementTitle || l.announcement?.title || '(untitled)',
    currentStatus: l.announcement?.status ?? null,
    action: l.action,
    fromStatus: l.fromStatus,
    toStatus: l.toStatus,
    reason: l.reason || '',
    comment: l.comment || '',
    submittedBy: author && author.name ? { _id: author._id, name: author.name, role: author.role } : null,
    reviewedBy: l.actor ? { _id: l.actor._id, name: l.actor.name, role: l.actor.role } : null,
    at: l.createdAt,
  };
}

const LOG_POPULATE = [
  { path: 'actor', select: PEOPLE },
  { path: 'submittedBy', select: PEOPLE },
  { path: 'announcement', select: 'title status createdBy', populate: { path: 'createdBy', select: PEOPLE }, options: { withDeleted: true } },
];

// ---------------------------------------------------------------- queries

export async function pendingQueue(user, q) {
  await expireDueAnnouncements();
  const and = [{ status: S.PENDING }];
  if (q.category) and.push({ category: q.category });
  if (q.priority) and.push({ priority: q.priority });
  if (q.emergency === 'true') and.push({ isEmergency: true });
  if (q.emergency === 'false') and.push({ isEmergency: false });
  if (q.search) {
    const rx = new RegExp(escapeRegex(q.search), 'i');
    and.push({ $or: [{ title: rx }, { 'content.text': rx }, { description: rx }] });
  }
  const filter = { $and: and };
  const skip = (q.page - 1) * q.limit;

  let items;
  if (q.sort === 'priority') {
    // Emergency first, then high → normal → low, then oldest submission (fair queue).
    const rank = { $switch: { branches: [
      { case: { $eq: ['$priority', 'emergency'] }, then: 0 },
      { case: { $eq: ['$priority', 'high'] }, then: 1 },
      { case: { $eq: ['$priority', 'normal'] }, then: 2 },
    ], default: 3 } };
    const ids = await Announcement.aggregate([
      { $match: { ...filter, isDeleted: { $ne: true } } },
      { $addFields: { _rank: rank } },
      { $sort: { _rank: 1, submittedAt: 1, _id: 1 } },
      { $skip: skip },
      { $limit: q.limit },
      { $project: { _id: 1 } },
    ]);
    const docs = await Announcement.find({ _id: { $in: ids.map((d) => d._id) } }).populate(LIST_POPULATE);
    const order = new Map(ids.map((d, i) => [String(d._id), i]));
    items = docs.sort((a, b) => order.get(String(a._id)) - order.get(String(b._id)));
  } else {
    const sort = {
      oldest: { submittedAt: 1, _id: 1 },
      newest: { submittedAt: -1, _id: -1 },
      start_asc: { startAt: 1, submittedAt: 1 },
    }[q.sort];
    items = await Announcement.find(filter).populate(LIST_POPULATE).sort(sort).skip(skip).limit(q.limit);
  }
  const total = await Announcement.countDocuments(filter);
  return {
    items: items.map((a) => toDTO(a, user)),
    meta: { page: q.page, limit: q.limit, total, totalPages: Math.max(1, Math.ceil(total / q.limit)) },
  };
}

/** Numbers and short lists for the Principal dashboard. */
export async function approvalSummary(user) {
  await expireDueAnnouncements();
  const startOfToday = parseDateInput(`${new Date().toLocaleDateString('en-CA', { timeZone: env.collegeTimezone })}T00:00`, env.collegeTimezone);

  const [counts, recent, highPriority, emergencies, myRecent, decidedToday] = await Promise.all([
    Announcement.aggregate([
      { $match: { isDeleted: { $ne: true }, status: { $in: [S.PENDING, S.APPROVED, S.REJECTED, S.SCHEDULED, S.PUBLISHED] } } },
      { $group: { _id: '$status', n: { $sum: 1 } } },
    ]),
    Announcement.find({ status: S.PENDING }).populate(LIST_POPULATE).sort({ submittedAt: -1 }).limit(5),
    Announcement.find({ status: S.PENDING, priority: 'high' }).populate(LIST_POPULATE).sort({ submittedAt: 1 }).limit(5),
    Announcement.find({ status: S.PENDING, isEmergency: true }).populate(LIST_POPULATE).sort({ submittedAt: 1 }).limit(5),
    ApprovalLog.find({ actor: user.id, action: { $in: ['approved', 'rejected', 'emergency_authorized'] } })
      .sort({ createdAt: -1 })
      .limit(5)
      .populate(LOG_POPULATE)
      .lean(),
    ApprovalLog.aggregate([
      { $match: { createdAt: { $gte: startOfToday }, action: { $in: ['approved', 'rejected', 'emergency_authorized'] } } },
      { $group: { _id: '$action', n: { $sum: 1 } } },
    ]),
  ]);

  const c = Object.fromEntries(counts.map((r) => [r._id, r.n]));
  const t = Object.fromEntries(decidedToday.map((r) => [r._id, r.n]));
  const [highCount, emergencyCount] = await Promise.all([
    Announcement.countDocuments({ status: S.PENDING, priority: 'high' }),
    Announcement.countDocuments({ status: S.PENDING, isEmergency: true }),
  ]);
  return {
    counts: {
      pending: c[S.PENDING] || 0,
      approved: c[S.APPROVED] || 0,
      approvedTotal: (c[S.APPROVED] || 0) + (c[S.SCHEDULED] || 0) + (c[S.PUBLISHED] || 0),
      rejected: c[S.REJECTED] || 0,
      highPriorityPending: highCount,
      emergencyPending: emergencyCount,
    },
    today: { approved: (t.approved || 0) + (t.emergency_authorized || 0), rejected: t.rejected || 0 },
    recentlySubmitted: recent.map((a) => toDTO(a, user)),
    highPriority: highPriority.map((a) => toDTO(a, user)),
    emergencies: emergencies.map((a) => toDTO(a, user)),
    myRecentDecisions: myRecent.map(logDTO),
    canApprove: true,
  };
}

/** Everything a reviewer needs on one page. */
export async function reviewDetail(user, id) {
  await expireDueAnnouncements();
  const ann = await loadDetailed(id);
  if (!ann) throw ApiError.notFound('Announcement not found');
  const logs = await ApprovalLog.find({ announcement: id }).sort({ createdAt: -1 }).populate(LOG_POPULATE).lean();
  const denial = ann.status === S.PENDING ? approvalDenial(user, ann) : null;
  return {
    announcement: toDTO(ann, user),
    approvalHistory: logs.map(logDTO),
    reviewBlockedReason: denial ? { code: denial.code, message: denial.message } : null,
  };
}

export async function approvalHistory(user, q) {
  const filter = {};
  if (q.action?.length) filter.action = { $in: q.action };
  if (q.mine === 'true') filter.actor = user.id;
  if (q.search) filter.announcementTitle = new RegExp(escapeRegex(q.search), 'i');
  if (q.from || q.to) {
    filter.createdAt = {};
    if (q.from) filter.createdAt.$gte = parseDateInput(`${q.from}T00:00`, env.collegeTimezone);
    if (q.to) filter.createdAt.$lt = new Date(parseDateInput(`${q.to}T00:00`, env.collegeTimezone).getTime() + 86400000);
  }
  const [items, total] = await Promise.all([
    ApprovalLog.find(filter).sort({ createdAt: -1, _id: -1 }).skip((q.page - 1) * q.limit).limit(q.limit).populate(LOG_POPULATE).lean(),
    ApprovalLog.countDocuments(filter),
  ]);
  return {
    items: items.map(logDTO),
    meta: { page: q.page, limit: q.limit, total, totalPages: Math.max(1, Math.ceil(total / q.limit)) },
  };
}

// ---------------------------------------------------------------- decisions

async function loadReviewable(user, id) {
  await expireDueAnnouncements();
  const ann = await Announcement.findById(id);
  const denial = approvalDenial(user, ann);
  if (denial) throw denial;
  return ann;
}

/**
 * Change PENDING → newStatus only if nobody else reviewed or changed it meanwhile
 * (conditional update on status + revision prevents double approval).
 */
async function transition(ann, set) {
  const guard = { _id: ann._id, status: S.PENDING, ...(ann.revision != null ? { revision: ann.revision } : {}) };
  const res = await Announcement.updateOne(guard, { $set: set });
  if (!res.modifiedCount) {
    throw new ApiError(409, 'ALREADY_REVIEWED', 'This announcement was changed or reviewed by someone else. Refresh and try again.');
  }
}

export async function approve(user, id, { comment = '' }, req) {
  const ann = await loadReviewable(user, id);
  const now = new Date();
  const set = {
    status: S.APPROVED,
    approvedBy: user.id,
    approvedAt: now,
    approvalComment: comment,
    rejectedBy: null,
    rejectedAt: null,
    rejectionReason: '',
  };
  if (ann.isEmergency) Object.assign(set, { emergencyAuthorizedBy: user.id, emergencyAuthorizedAt: now });
  await transition(ann, set);

  const action = ann.isEmergency ? 'emergency_authorized' : 'approved';
  const log = await ApprovalLog.create({
    announcement: ann._id,
    announcementTitle: ann.title,
    submittedBy: ann.createdBy,
    action,
    actor: user.id,
    actorRole: user.role,
    fromStatus: S.PENDING,
    toStatus: S.APPROVED,
    comment,
    revision: ann.revision,
  });
  await recordAudit(req, {
    action: ann.isEmergency ? 'announcement.emergency_authorize' : 'announcement.approve',
    entityType: 'Announcement',
    entityId: ann._id,
    message: `${ann.isEmergency ? 'Authorised emergency alert' : 'Approved'} "${ann.title}"`,
    metadata: { fromStatus: S.PENDING, toStatus: S.APPROVED, comment },
  });

  // Notifications: author (unless self-authorised emergency) and LED operators.
  const author = String(ann.createdBy);
  if (author !== String(user.id)) {
    await notifyUsers([author], {
      type: 'announcement_approved',
      title: 'Announcement approved',
      message: `"${ann.title}" was approved by ${user.name}${comment ? `: ${comment}` : ''}`,
      link: `/announcements/${ann._id}`,
      entityType: 'Announcement',
      entityId: ann._id,
    });
  }
  const operators = await operatorIds();
  await notifyUsers(operators, {
    type: 'announcement_ready_to_publish',
    title: ann.isEmergency ? 'Emergency alert ready to publish' : 'Approved announcement ready to publish',
    message: `"${ann.title}" is approved and can be published`,
    link: `/announcements/${ann._id}`,
    entityType: 'Announcement',
    entityId: ann._id,
  });
  const payload = { id: String(ann._id), title: ann.title, status: S.APPROVED, isEmergency: ann.isEmergency };
  emitToUsers([author, ...(await approverIds())], 'announcement:approved', payload);
  emitToRole('led_operator', 'announcement:approved', payload);

  return { announcement: toDTO(await loadDetailed(ann._id), user), log: { _id: log._id, action, at: log.createdAt } };
}

export async function reject(user, id, { reason }, req) {
  const ann = await loadReviewable(user, id);
  await transition(ann, {
    status: S.REJECTED,
    rejectedBy: user.id,
    rejectedAt: new Date(),
    rejectionReason: reason,
    approvedBy: null,
    approvedAt: null,
  });

  const log = await ApprovalLog.create({
    announcement: ann._id,
    announcementTitle: ann.title,
    submittedBy: ann.createdBy,
    action: 'rejected',
    actor: user.id,
    actorRole: user.role,
    fromStatus: S.PENDING,
    toStatus: S.REJECTED,
    reason,
    revision: ann.revision,
  });
  await recordAudit(req, {
    action: 'announcement.reject',
    entityType: 'Announcement',
    entityId: ann._id,
    message: `Rejected "${ann.title}": ${reason}`,
    metadata: { fromStatus: S.PENDING, toStatus: S.REJECTED, reason },
  });

  const author = String(ann.createdBy);
  await notifyUsers([author], {
    type: 'announcement_rejected',
    title: 'Announcement needs changes',
    message: `"${ann.title}" was rejected by ${user.name}: ${reason}`,
    link: `/announcements/${ann._id}`,
    entityType: 'Announcement',
    entityId: ann._id,
  });
  emitToUsers([author, ...(await approverIds())], 'announcement:rejected', {
    id: String(ann._id),
    title: ann.title,
    status: S.REJECTED,
    reason,
  });

  return { announcement: toDTO(await loadDetailed(ann._id), user), log: { _id: log._id, action: 'rejected', at: log.createdAt } };
}
