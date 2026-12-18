import mongoose from 'mongoose';
import { ERP_DATA_TYPES, ERP_SYNC_STATUS_VALUES, ERP_SYNC_TRIGGERS } from '../config/constants.js';

const { Schema } = mongoose;

/**
 * ERP SYNC RUN (Phase 8) — the history of one synchronisation.
 * status: running → success (every endpoint OK) | partial (some endpoints failed) | failed.
 * A run left "running" by a crashed process is closed as failed ("interrupted") by the planner.
 */
const countsSchema = {
  fetched: { type: Number, default: 0 },
  created: { type: Number, default: 0 },
  updated: { type: Number, default: 0 },
  unchanged: { type: Number, default: 0 },
  invalid: { type: Number, default: 0 },
  duplicates: { type: Number, default: 0 },
  drafts: { type: Number, default: 0 },
};

const erpSyncRunSchema = new Schema(
  {
    connection: { type: Schema.Types.ObjectId, ref: 'ErpConnection', required: true },
    mode: { type: String, enum: ['mock', 'rest'], required: true },
    trigger: { type: String, enum: ERP_SYNC_TRIGGERS, required: true },
    status: { type: String, enum: ERP_SYNC_STATUS_VALUES, default: 'running' },
    triggeredBy: { type: Schema.Types.ObjectId, ref: 'User', default: null }, // null = scheduler
    attempt: { type: Number, default: 1 },
    startedAt: { type: Date, default: Date.now },
    finishedAt: { type: Date, default: null },
    durationMs: { type: Number, default: null },
    counts: countsSchema,
    perType: {
      type: [
        {
          type: { type: String, enum: ERP_DATA_TYPES },
          ...countsSchema,
          ok: { type: Boolean, default: true },
          error: { type: String, maxlength: 300, default: '' },
          _id: false,
        },
      ],
      default: [],
    },
    // Per-endpoint / per-step failures (named "failures": "errors" is reserved by Mongoose)
    failures: {
      type: [{ type: { type: String }, code: { type: String, maxlength: 60 }, message: { type: String, maxlength: 300 }, _id: false }],
      default: [],
    },
    message: { type: String, maxlength: 300, default: '' },
  },
  { timestamps: true },
);

erpSyncRunSchema.index({ connection: 1, startedAt: -1 });
erpSyncRunSchema.index({ status: 1, startedAt: -1 });

export const ErpSyncRun = mongoose.models.ErpSyncRun || mongoose.model('ErpSyncRun', erpSyncRunSchema);
