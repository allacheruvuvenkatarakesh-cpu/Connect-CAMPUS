import mongoose from 'mongoose';
import { EMERGENCY_STATUS, EMERGENCY_STATUS_VALUES, SEVERITIES } from '../config/constants.js';

const { Schema } = mongoose;

/**
 * EMERGENCY ALERT (Phase 6).
 *   pending_approval → approved → scheduled/active → expired
 *                    ↘ rejected            ↘ cancelled (any time before expiry)
 *
 * When approved, a backing Announcement (category "emergency", with the approval recorded) is
 * created, so publishing, delivery tracking and the display engine are exactly the same code
 * as for normal announcements. Emergency display content takes precedence on its screens
 * (priority queue tier 4) without deleting anything else.
 *
 * `events` is the alert's own append-only history (the service only ever $push-es to it);
 * every action is also written to the audit log.
 */
const eventSchema = new Schema(
  {
    at: { type: Date, required: true, default: Date.now },
    action: { type: String, required: true, maxlength: 40 },
    by: { type: Schema.Types.ObjectId, ref: 'User', default: null }, // null = system
    detail: { type: String, maxlength: 500, default: '' },
  },
  { _id: false },
);

const emergencyAlertSchema = new Schema(
  {
    title: { type: String, required: true, trim: true, minlength: 3, maxlength: 120 },
    message: { type: String, required: true, trim: true, minlength: 3, maxlength: 500 },
    severity: { type: String, enum: SEVERITIES, required: true },
    targetScreens: {
      type: [{ type: Schema.Types.ObjectId, ref: 'Screen' }],
      validate: { validator: (v) => Array.isArray(v) && v.length > 0 && v.length <= 100, message: 'Choose 1–100 screens' },
    },
    startAt: { type: Date, required: true },
    endAt: { type: Date, required: true },
    timezone: { type: String, default: 'Asia/Kolkata' },
    status: { type: String, enum: EMERGENCY_STATUS_VALUES, default: EMERGENCY_STATUS.PENDING },

    createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    approvedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    approvedAt: { type: Date, default: null },
    approvalComment: { type: String, maxlength: 500, default: '' },
    selfApproved: { type: Boolean, default: false },
    rejectedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    rejectedAt: { type: Date, default: null },
    rejectionReason: { type: String, maxlength: 500, default: '' },
    publishedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    publishedAt: { type: Date, default: null },
    publishCount: { type: Number, default: 0 },
    cancelledBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    cancelledAt: { type: Date, default: null },
    cancelReason: { type: String, maxlength: 500, default: '' },
    expiredAt: { type: Date, default: null },

    announcement: { type: Schema.Types.ObjectId, ref: 'Announcement', default: null },
    events: { type: [eventSchema], default: [] },
  },
  { timestamps: true },
);

emergencyAlertSchema.index({ status: 1, startAt: 1 });
emergencyAlertSchema.index({ createdAt: -1 });
emergencyAlertSchema.index({ severity: 1, createdAt: -1 });

emergencyAlertSchema.pre('validate', function validateWindow() {
  if (this.startAt && this.endAt && this.endAt <= this.startAt) this.invalidate('endAt', 'Expiry must be after the start time');
  if (this.status === EMERGENCY_STATUS.REJECTED && !this.rejectionReason) this.invalidate('rejectionReason', 'A reason is required');
  if (this.status === EMERGENCY_STATUS.CANCELLED && !this.cancelReason) this.invalidate('cancelReason', 'A reason is required');
  const needsApproval = [EMERGENCY_STATUS.APPROVED, EMERGENCY_STATUS.SCHEDULED, EMERGENCY_STATUS.ACTIVE];
  if (needsApproval.includes(this.status) && (!this.approvedBy || !this.approvedAt)) {
    this.invalidate('status', 'An emergency alert must be authorised before it can be published');
  }
});

export const EmergencyAlert = mongoose.models.EmergencyAlert || mongoose.model('EmergencyAlert', emergencyAlertSchema);
