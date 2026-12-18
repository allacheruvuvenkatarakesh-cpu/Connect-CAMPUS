import { ROLES } from '../config/constants.js';
import { Notification, User } from '../models/index.js';
import { emitToUser } from '../socket/index.js';
import { ApiError } from '../utils/ApiError.js';
import { topicForNotification } from './pushPolicy.js';
import { pushEnabled, queuePush } from './pushService.js';

export function toNotificationDTO(n) {
  return {
    _id: String(n._id),
    type: n.type,
    title: n.title,
    message: n.message,
    link: n.link,
    entityType: n.entityType,
    entityId: n.entityId ? String(n.entityId) : null,
    isRead: n.isRead,
    readAt: n.readAt,
    createdAt: n.createdAt,
    // Phase 10
    topic: n.topic || topicForNotification(n),
    priority: n.priority || 'normal',
    category: n.category || null,
    push: n.push?.status ? { status: n.push.status, devices: n.push.devices || 0, accepted: n.push.accepted || 0, failed: n.push.failed || 0, at: n.push.at || null } : null,
  };
}

/**
 * Store a notification for each recipient, push it live over Socket.IO and (Phase 10) queue a
 * push notification to their registered devices. Preferences are applied by the push worker.
 */
export async function notifyUsers(recipientIds, { type, title, message = '', link = '', entityType = null, entityId = null, priority = 'normal' }) {
  const ids = [...new Set((recipientIds || []).filter(Boolean).map(String))];
  if (!ids.length) return [];
  const topic = topicForNotification({ type });
  const push = { status: pushEnabled() ? 'pending' : 'disabled' };
  const docs = await Notification.insertMany(
    ids.map((recipient) => ({ recipient, type, title, message, link, entityType, entityId, topic, priority, push })),
  );
  for (const d of docs) emitToUser(d.recipient, 'notification:new', toNotificationDTO(d));
  await queuePush(docs);
  return docs;
}

/** Active users who may approve: every Principal, plus explicitly authorised Super Admins. */
export async function approverIds({ exclude } = {}) {
  const users = await User.find({
    isActive: true,
    $or: [{ role: ROLES.PRINCIPAL }, { role: ROLES.SUPER_ADMIN, canApproveAnnouncements: true }],
    ...(exclude ? { _id: { $ne: exclude } } : {}),
  })
    .select('_id')
    .lean();
  return users.map((u) => String(u._id));
}

export async function operatorIds() {
  const users = await User.find({ isActive: true, role: ROLES.LED_OPERATOR }).select('_id').lean();
  return users.map((u) => String(u._id));
}

// ---------------------------------------------------------------- notification center API

export async function listNotifications(user, { page, limit, unread, topic, type }) {
  const filter = {
    recipient: user.id,
    ...(unread === 'true' ? { isRead: false } : {}),
    ...(topic ? { topic } : {}),
    ...(type ? { type } : {}),
  };
  const [items, total, unreadCount] = await Promise.all([
    Notification.find(filter).sort({ createdAt: -1, _id: -1 }).skip((page - 1) * limit).limit(limit).lean(),
    Notification.countDocuments(filter),
    Notification.countDocuments({ recipient: user.id, isRead: false }),
  ]);
  return {
    items: items.map(toNotificationDTO),
    meta: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)), unreadCount },
  };
}

export async function unreadCount(user) {
  return Notification.countDocuments({ recipient: user.id, isRead: false });
}

/** Users can only mark THEIR OWN notifications; others' return 404. */
export async function markRead(user, id) {
  const n = await Notification.findOneAndUpdate(
    { _id: id, recipient: user.id },
    { $set: { isRead: true, readAt: new Date() } },
    { new: true },
  ).lean();
  if (!n) throw ApiError.notFound('Notification not found');
  return toNotificationDTO(n);
}

export async function markAllRead(user) {
  const res = await Notification.updateMany({ recipient: user.id, isRead: false }, { $set: { isRead: true, readAt: new Date() } });
  return { updated: res.modifiedCount };
}
