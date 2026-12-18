import mongoose from 'mongoose';
import { JOB_STATUSES } from '../config/constants.js';

const { Schema } = mongoose;

/**
 * PERSISTENT BACKGROUND JOB (the scheduler's queue, stored in MongoDB).
 *
 * Why MongoDB instead of BullMQ + Redis: the platform already depends on MongoDB, and Redis has
 * no supported Windows build. Jobs survive restarts because they live in the database.
 *
 * Reliability rules:
 *  - `uniqueKey` is unique: the same job (e.g. "activate occurrence X of schedule Y, revision 3")
 *    can only ever be stored once, however many times it is enqueued → no duplicate execution.
 *  - A worker CLAIMS a job atomically (findOneAndUpdate on status), so two workers or two API
 *    instances never run the same job at the same time.
 *  - A claim is a lease (`lockedUntil`). If the process dies mid-job, the lease runs out and the
 *    job is picked up again after the restart (server restart recovery).
 *  - Failures are retried with exponential backoff up to `maxAttempts`, then marked failed.
 */
const jobSchema = new Schema(
  {
    type: { type: String, required: true, maxlength: 60 },
    uniqueKey: { type: String, required: true, maxlength: 300 },
    payload: { type: Schema.Types.Mixed, default: {} },
    runAt: { type: Date, required: true },
    status: { type: String, enum: JOB_STATUSES, default: 'queued' },
    attempts: { type: Number, default: 0, min: 0 },
    maxAttempts: { type: Number, default: 5, min: 1, max: 50 },
    lockedBy: { type: String, default: null },
    lockedUntil: { type: Date, default: null },
    startedAt: { type: Date, default: null },
    finishedAt: { type: Date, default: null },
    lastError: { type: String, maxlength: 1000, default: '' },
    result: { type: Schema.Types.Mixed, default: null },
    // Groups jobs that belong to one entity, so they can be cancelled together.
    ref: { type: String, maxlength: 100, default: null },
  },
  { timestamps: true },
);

jobSchema.index({ uniqueKey: 1 }, { unique: true });
jobSchema.index({ status: 1, runAt: 1 });
jobSchema.index({ status: 1, lockedUntil: 1 });
jobSchema.index({ ref: 1, status: 1 });
// Finished jobs are cleaned up after 30 days (failed jobs are kept for investigation).
jobSchema.index(
  { finishedAt: 1 },
  { expireAfterSeconds: 30 * 24 * 3600, partialFilterExpression: { status: { $in: ['completed', 'cancelled'] } } },
);

export const Job = mongoose.models.Job || mongoose.model('Job', jobSchema);
