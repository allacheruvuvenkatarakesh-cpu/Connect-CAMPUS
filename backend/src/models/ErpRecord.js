import mongoose from 'mongoose';
import { ERP_DATA_TYPES, ERP_RECORD_STATUS_VALUES } from '../config/constants.js';

const { Schema } = mongoose;

/**
 * ERP RECORD (Phase 8) — one item imported from an ERP endpoint, after validation.
 *
 * Duplicate prevention: one document per (connection, type, externalId), enforced by a unique
 * index. A sync compares a hash of the validated data: same hash → "unchanged"; different →
 * "updated" with version + 1. Invalid items are kept (status "invalid", with the reasons) so
 * administrators can see and fix them at the ERP, but they never become announcements.
 *
 * `data` holds only VALIDATED, sanitised fields (see services/erp/erpPolicy.js). The raw ERP
 * payload is not stored.
 */
const erpRecordSchema = new Schema(
  {
    connection: { type: Schema.Types.ObjectId, ref: 'ErpConnection', required: true },
    type: { type: String, enum: ERP_DATA_TYPES, required: true },
    externalId: { type: String, required: true, trim: true, maxlength: 120 },
    hash: { type: String, required: true },
    version: { type: Number, default: 1 },
    data: { type: Schema.Types.Mixed, default: {} },
    status: { type: String, enum: ERP_RECORD_STATUS_VALUES, default: 'new' },
    validationErrors: {
      type: [{ field: { type: String, maxlength: 60 }, message: { type: String, maxlength: 200 }, _id: false }],
      default: [],
    },
    // Department matched by code (reference only — the ERP never edits departments)
    department: { type: Schema.Types.ObjectId, ref: 'Department', default: null },
    ignored: { type: Boolean, default: false },
    // Announcement drafted from this record (latest) and the record version it was made from
    announcement: { type: Schema.Types.ObjectId, ref: 'Announcement', default: null },
    draftedVersion: { type: Number, default: null },
    changedSinceDraft: { type: Boolean, default: false },
    firstSeenAt: { type: Date, default: Date.now },
    lastSeenAt: { type: Date, default: Date.now },
    lastSyncRun: { type: Schema.Types.ObjectId, ref: 'ErpSyncRun', default: null },
  },
  { timestamps: true },
);

erpRecordSchema.index({ connection: 1, type: 1, externalId: 1 }, { unique: true });
erpRecordSchema.index({ status: 1, type: 1, updatedAt: -1 });
erpRecordSchema.index({ announcement: 1 });

export const ErpRecord = mongoose.models.ErpRecord || mongoose.model('ErpRecord', erpRecordSchema);
