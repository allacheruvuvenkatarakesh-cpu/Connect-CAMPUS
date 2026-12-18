import mongoose from 'mongoose';
import { ANNOUNCEMENT_STATUS_VALUES, APPROVAL_ACTIONS, ROLE_VALUES } from '../config/constants.js';
import { makeAppendOnly } from './plugins/appendOnly.js';

const { Schema } = mongoose;

/**
 * Immutable record of every workflow decision on an announcement.
 *   announcement  — Announcement ID
 *   submittedBy   — author of the announcement
 *   reviewedBy    — who performed the action (stored as `actor`; for submissions, the submitter)
 *   action        — submitted | resubmitted | approved | rejected | emergency_authorized | withdrawn
 *   fromStatus / toStatus — previous and new status
 *   reason        — rejection reason (required for "rejected")
 *   comment       — optional note from the reviewer on approval
 *   createdAt     — timestamp
 * Append-only: updates and deletes are blocked by the appendOnly plugin, and there is no API
 * that modifies or deletes these records.
 */
const approvalLogSchema = new Schema(
  {
    announcement: { type: Schema.Types.ObjectId, ref: 'Announcement', required: true },
    announcementTitle: { type: String, trim: true, maxlength: 150, default: '' }, // snapshot at decision time
    submittedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    action: { type: String, enum: APPROVAL_ACTIONS, required: true },
    actor: { type: Schema.Types.ObjectId, ref: 'User', required: true, alias: 'reviewedBy' },
    actorRole: { type: String, enum: ROLE_VALUES, required: true },
    fromStatus: { type: String, enum: ANNOUNCEMENT_STATUS_VALUES, required: true },
    toStatus: { type: String, enum: ANNOUNCEMENT_STATUS_VALUES, required: true },
    reason: { type: String, trim: true, maxlength: 500, default: '' },
    comment: { type: String, trim: true, maxlength: 500, default: '' },
    revision: { type: Number, default: 1 },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

approvalLogSchema.index({ announcement: 1, createdAt: -1 });
approvalLogSchema.index({ actor: 1, createdAt: -1 });
approvalLogSchema.index({ action: 1, createdAt: -1 });
approvalLogSchema.index({ submittedBy: 1, createdAt: -1 });

approvalLogSchema.pre('validate', function requireReason() {
  if (this.action === 'rejected' && !this.reason) {
    this.invalidate('reason', 'A rejection reason is required');
  }
});

makeAppendOnly(approvalLogSchema);

export const ApprovalLog = mongoose.models.ApprovalLog || mongoose.model('ApprovalLog', approvalLogSchema);
