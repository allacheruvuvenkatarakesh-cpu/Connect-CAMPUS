import mongoose from 'mongoose';
import { makeAppendOnly } from './plugins/appendOnly.js';

const { Schema } = mongoose;

const auditLogSchema = new Schema(
  {
    actor: { type: Schema.Types.ObjectId, ref: 'User', default: null }, // null = system
    actorRole: { type: String, default: 'system' },
    action: { type: String, required: true, trim: true, maxlength: 80 }, // e.g. "announcement.approve"
    entityType: { type: String, required: true, trim: true, maxlength: 40 },
    entityId: { type: Schema.Types.ObjectId, default: null },
    outcome: { type: String, enum: ['success', 'failure', 'denied'], default: 'success' },
    message: { type: String, trim: true, maxlength: 500, default: '' },
    metadata: { type: Schema.Types.Mixed, default: {} },
    ip: { type: String, default: null },
    userAgent: { type: String, maxlength: 300, default: null },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

auditLogSchema.index({ createdAt: -1 });
auditLogSchema.index({ actor: 1, createdAt: -1 });
auditLogSchema.index({ entityType: 1, entityId: 1, createdAt: -1 });
auditLogSchema.index({ action: 1, createdAt: -1 });
makeAppendOnly(auditLogSchema);

export const AuditLog = mongoose.models.AuditLog || mongoose.model('AuditLog', auditLogSchema);
