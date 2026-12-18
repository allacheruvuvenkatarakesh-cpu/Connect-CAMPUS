import mongoose from 'mongoose';
import { ANNOUNCEMENT_STATUS as S, ROLE_LABELS } from '../config/constants.js';
import { PERMISSIONS as P, hasPermission } from '../config/permissions.js';
import { Announcement, AnnouncementState, EmergencyAlert, Notification, PublishingLog } from '../models/index.js';
import { ApiError } from '../utils/ApiError.js';
import { escapeRegex } from '../utils/sanitize.js';
import { canUserApprove, canView, visibilityFilter } from './announcementPolicy.js';
import { expireDueAnnouncements } from './announcementService.js';
import { operatorSummary } from './ledJobService.js';
import { signMediaUrl } from './mediaService.js';
import { feedForMeFilter } from './pushPolicy.js';

/**
 * Phase 10: mobile API. Read-only views over existing data, shaped small for phones.
 * Every query starts from announcementPolicy.visibilityFilter (the same rule as the web app), so
 * the mobile app can never show more than the user is allowed to see.
 */

const LIST_FIELDS = 'title description content.text category priority isEmergency audience department targetDepartments publishedAt startAt endAt contentType content.media languageVersions status createdBy';
const clip = (s, n) => {
  const t = String(s || '').replace(/\s+/g, ' ').trim();
  return t.length > n ? `${t.slice(0, n - 1)}…` : t;
};
const ref = (d) => (d && d.name ? { _id: String(d._id), name: d.name, code: d.code } : null);
const oid = (v) => new mongoose.Types.ObjectId(String(v));

function itemDTO(a, state) {
  const te = a.languageVersions?.te || null;
  return {
    _id: String(a._id),
    title: a.title,
    summary: clip(a.content?.text || a.description, 180),
    te: te?.title ? { title: te.title, summary: clip(te.text || te.description, 180) } : null,
    category: a.category,
    priority: a.priority,
    isEmergency: Boolean(a.isEmergency),
    audience: a.audience || 'all',
    department: ref(a.department),
    targetDepartments: (a.targetDepartments || []).map(ref).filter(Boolean),
    status: a.status,
    publishedAt: a.publishedAt,
    startAt: a.startAt,
    endAt: a.endAt,
    hasMedia: Boolean(a.content?.media),
    mediaType: ['image', 'video'].includes(a.contentType) ? a.contentType : null,
    isRead: Boolean(state?.readAt),
    isSaved: Boolean(state?.savedAt),
  };
}

async function statesFor(userId, annIds) {
  if (!annIds.length) return new Map();
  const rows = await AnnouncementState.find({ user: userId, announcement: { $in: annIds } }).lean();
  return new Map(rows.map((r) => [String(r.announcement), r]));
}

async function readIdsOf(userId) {
  return (await AnnouncementState.find({ user: userId, readAt: { $ne: null } }).select('announcement').lean()).map((r) => r.announcement);
}

/** The base filter of the mobile feed: visible to the user AND published (live). */
function feedBase(user, scope = 'for_me') {
  const and = [visibilityFilter(user), { status: S.PUBLISHED }];
  if (scope !== 'all') and.push(feedForMeFilter(user));
  return and;
}

export async function mobileFeed(user, q) {
  await expireDueAnnouncements();
  const and = feedBase(user, q.scope);
  if (q.category) and.push({ category: q.category });
  if (q.department) and.push({ $or: [{ targetDepartments: oid(q.department) }, { department: oid(q.department) }] });
  if (q.search) {
    const rx = new RegExp(escapeRegex(q.search), 'i');
    and.push({ $or: [{ title: rx }, { description: rx }, { 'content.text': rx }, { 'languageVersions.te.title': rx }, { 'languageVersions.te.text': rx }] });
  }
  if (q.saved === 'true') {
    const saved = (await AnnouncementState.find({ user: user.id, savedAt: { $ne: null } }).select('announcement').lean()).map((r) => r.announcement);
    and.push({ _id: { $in: saved } });
  }
  if (q.unread === 'true') and.push({ _id: { $nin: await readIdsOf(user.id) } });
  const filter = { $and: and };
  const [items, total] = await Promise.all([
    Announcement.find(filter)
      .select(LIST_FIELDS)
      .populate([{ path: 'department', select: 'name code' }, { path: 'targetDepartments', select: 'name code' }])
      .sort({ publishedAt: -1, _id: -1 })
      .skip((q.page - 1) * q.limit)
      .limit(q.limit)
      .lean(),
    Announcement.countDocuments(filter),
  ]);
  const states = await statesFor(user.id, items.map((a) => a._id));
  return {
    items: items.map((a) => itemDTO(a, states.get(String(a._id)))),
    meta: { page: q.page, limit: q.limit, total, totalPages: Math.max(1, Math.ceil(total / q.limit)), servedAt: new Date().toISOString() },
  };
}

/** Latest LED delivery per screen — only for users allowed to see delivery status. */
async function deliverySummary(user, ann) {
  const isOwner = String(ann.createdBy?._id ?? ann.createdBy) === String(user.id);
  const sameDept = user.department && ann.department && String(ann.department?._id ?? ann.department) === String(user.department);
  const allowed = hasPermission(user.role, P.SCREENS_MONITOR) || isOwner || (hasPermission(user.role, P.DELIVERY_READ_DEPARTMENT) && sameDept);
  if (!allowed) return null;
  const rows = await PublishingLog.aggregate([
    { $match: { announcement: ann._id } },
    { $sort: { createdAt: -1 } },
    { $group: { _id: '$screen', state: { $first: '$state' }, isSimulated: { $first: '$isSimulated' }, updatedAt: { $first: '$updatedAt' }, screenName: { $first: '$screenName' } } },
    { $lookup: { from: 'screens', localField: '_id', foreignField: '_id', as: 's', pipeline: [{ $project: { name: 1 } }] } },
  ]);
  const screens = rows.map((r) => ({ screen: { _id: String(r._id), name: r.s?.[0]?.name || r.screenName || 'Screen' }, state: r.state, isSimulated: r.isSimulated, updatedAt: r.updatedAt }));
  return {
    screens,
    simulatedOnly: screens.length > 0 && screens.every((s) => s.isSimulated),
    // True ONLY when a real (non-simulated) controller confirmed the display.
    physicalDisplayConfirmed: screens.some((s) => !s.isSimulated && s.state === 'display_confirmed'),
  };
}

export async function mobileAnnouncement(user, id) {
  await expireDueAnnouncements();
  const ann = await Announcement.findById(id)
    .populate([
      { path: 'department', select: 'name code' },
      { path: 'targetDepartments', select: 'name code' },
      { path: 'createdBy', select: 'name' },
      { path: 'approvedBy', select: 'name' },
    ])
    .lean();
  if (!ann || !canView(user, ann)) throw ApiError.notFound('Announcement not found');
  const state = (await statesFor(user.id, [ann._id])).get(String(ann._id));
  const te = ann.languageVersions?.te || null;
  const en = ann.languageVersions?.en || null;
  return {
    ...itemDTO(ann, state),
    description: ann.description || '',
    text: ann.content?.text || '',
    en: en ? { title: en.title || '', description: en.description || '', text: en.text || '' } : null,
    te: te ? { title: te.title || '', description: te.description || '', text: te.text || '' } : null,
    primaryLanguage: ann.primaryLanguage || 'en',
    mediaUrl: ann.content?.media ? signMediaUrl(ann.content.media) : null,
    author: ann.createdBy?.name || null,
    approvedBy: ann.approvedBy?.name || null,
    approvedAt: ann.approvedAt || null,
    rejectionReason: String(ann.createdBy?._id) === String(user.id) ? ann.rejectionReason || '' : undefined,
    readAt: state?.readAt || null,
    savedAt: state?.savedAt || null,
    delivery: await deliverySummary(user, ann),
    servedAt: new Date().toISOString(),
  };
}

/** Mark read/unread and saved/unsaved. Only announcements the user can see. */
export async function setAnnouncementState(user, id, { read, saved }) {
  const ann = await Announcement.findById(id).select('status createdBy audience department').lean();
  if (!ann || !canView(user, ann)) throw ApiError.notFound('Announcement not found');
  const set = {};
  if (read !== undefined) set.readAt = read ? new Date() : null;
  if (saved !== undefined) set.savedAt = saved ? new Date() : null;
  const st = await AnnouncementState.findOneAndUpdate({ user: user.id, announcement: ann._id }, { $set: set }, { upsert: true, new: true }).lean();
  return { _id: String(ann._id), isRead: Boolean(st.readAt), isSaved: Boolean(st.savedAt), readAt: st.readAt, savedAt: st.savedAt };
}

/** Bulk state from the offline outbox: [{ id, read?, saved?, at }]. Unknown/invisible ids are reported, not fatal. */
export async function syncAnnouncementStates(user, changes) {
  const results = [];
  for (const c of changes) {
    try {
      results.push({ id: c.id, ok: true, ...(await setAnnouncementState(user, c.id, c)) });
    } catch (err) {
      results.push({ id: c.id, ok: false, code: err.code || 'ERROR' });
    }
  }
  return { results };
}

export async function mobileDashboard(user, now = new Date()) {
  await expireDueAnnouncements();
  const base = { $and: feedBase(user, 'for_me') };
  const readIds = await readIdsOf(user.id);
  const [latest, unreadAnnouncements, categoryRows, saved, unreadNotifications, emergencies] = await Promise.all([
    Announcement.find(base).select(LIST_FIELDS).populate({ path: 'department', select: 'name code' }).sort({ publishedAt: -1, _id: -1 }).limit(6).lean(),
    Announcement.countDocuments({ $and: [...base.$and, { _id: { $nin: readIds } }] }),
    Announcement.aggregate([{ $match: { isDeleted: { $ne: true }, ...base } }, { $group: { _id: '$category', count: { $sum: 1 } } }]),
    AnnouncementState.countDocuments({ user: user.id, savedAt: { $ne: null } }),
    Notification.countDocuments({ recipient: user.id, isRead: false }),
    // LIVE emergencies only, straight from the database (never cached by the app).
    EmergencyAlert.find({ status: 'active', startAt: { $lte: now }, endAt: { $gt: now } }).select('title message severity startAt endAt').sort({ startAt: -1 }).limit(5).lean(),
  ]);
  const states = await statesFor(user.id, latest.map((a) => a._id));

  const widgets = {};
  if (hasPermission(user.role, P.ANN_CREATE)) {
    const rows = await Announcement.aggregate([{ $match: { createdBy: oid(user.id), isDeleted: { $ne: true } } }, { $group: { _id: '$status', count: { $sum: 1 } } }]);
    widgets.mine = Object.fromEntries(rows.map((r) => [r._id, r.count]));
  }
  if (hasPermission(user.role, P.ANN_READ_DEPARTMENT) && user.department) {
    const [pending, recent] = await Promise.all([
      Announcement.countDocuments({ department: user.department, status: S.PENDING }),
      Announcement.find({ department: user.department, status: { $ne: S.DRAFT } }).select('title status category createdBy updatedAt').populate({ path: 'createdBy', select: 'name' }).sort({ updatedAt: -1 }).limit(5).lean(),
    ]);
    widgets.department = { pending, recent: recent.map((a) => ({ _id: String(a._id), title: a.title, status: a.status, category: a.category, author: a.createdBy?.name || null, updatedAt: a.updatedAt })) };
  }
  if (canUserApprove(user)) {
    const [pending, emergencyPending] = await Promise.all([
      Announcement.countDocuments({ status: S.PENDING, createdBy: { $ne: user.id } }),
      EmergencyAlert.countDocuments({ status: 'pending_approval' }),
    ]);
    widgets.approvals = { pending, emergencyPending };
  }
  if (hasPermission(user.role, P.SCREENS_MONITOR)) {
    const s = await operatorSummary(now);
    widgets.led = {
      simulatorMode: s.simulatorMode,
      pendingJobs: s.pendingJobs,
      failed24h: (s.last24h.real.failed || 0) + (s.last24h.simulated.failed || 0),
      gatewaysOnline: s.gateways.filter((g) => g.connected).length,
      gatewaysTotal: s.gateways.length,
      screens: s.screens.length,
    };
  }

  return {
    servedAt: now.toISOString(),
    user: { name: user.name, role: user.role, roleLabel: ROLE_LABELS[user.role] || user.role, department: user.department ? String(user.department) : null },
    counts: { unreadAnnouncements, unreadNotifications, saved },
    latest: latest.map((a) => itemDTO(a, states.get(String(a._id)))),
    categories: Object.fromEntries(categoryRows.map((r) => [r._id, r.count])),
    emergencies: emergencies.map((e) => ({ _id: String(e._id), title: e.title, message: e.message, severity: e.severity, startAt: e.startAt, endAt: e.endAt, live: true })),
    widgets,
  };
}
