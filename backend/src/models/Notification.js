import mongoose from 'mongoose';
import { NOTIFICATION_TYPES, PUSH_STATUSES, PUSH_TOPICS } from '../config/constants.js';

const { Schema } = mongoose;

const notificationSchema = new Schema(
  {
    recipient: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    type: { type: String, enum: NOTIFICATION_TYPES, required: true },
    title: { type: String, required: true, trim: true, maxlength: 150 },
    message: { type: String, trim: true, maxlength: 500, default: '' },
    link: { type: String, trim: true, maxlength: 300, default: '' }, // in-app route, e.g. /announcements/:id
    entityType: { type: String, maxlength: 40, default: null },
    entityId: { type: Schema.Types.ObjectId, default: null },
    isRead: { type: Boolean, default: false },
    readAt: { type: Date, default: null },
    // Phase 10: push notifications
    topic: { type: String, enum: [...PUSH_TOPICS, null], default: null },
    priority: { type: String, enum: ['normal', 'high', 'emergency'], default: 'normal' },
    category: { type: String, maxlength: 40, default: null }, // announcement category, for filtering
    // Same key for the same recipient = the same notification (prevents duplicates on retries).
    dedupeKey: { type: String, maxlength: 120, default: null },
    push: {
      status: { type: String, enum: [...PUSH_STATUSES, null], default: null },
      devices: { type: Number, default: 0 },
      accepted: { type: Number, default: 0 }, // accepted by the push service — NOT proof it was seen
      failed: { type: Number, default: 0 },
      at: { type: Date, default: null },
    },
  },
  { timestamps: true },
);

notificationSchema.index({ recipient: 1, isRead: 1, createdAt: -1 });
notificationSchema.index(
  { recipient: 1, dedupeKey: 1 },
  { unique: true, partialFilterExpression: { dedupeKey: { $type: 'string' } } },
);
notificationSchema.index({ 'push.status': 1, createdAt: 1 });
// Phase 11: notification history (newest first, optionally by topic) without an in-memory sort
notificationSchema.index({ recipient: 1, createdAt: -1 });
notificationSchema.index({ recipient: 1, topic: 1, createdAt: -1 });
// Auto-remove notifications after 90 days.
notificationSchema.index({ createdAt: 1 }, { expireAfterSeconds: 90 * 24 * 60 * 60 });

export const Notification = mongoose.models.Notification || mongoose.model('Notification', notificationSchema);
