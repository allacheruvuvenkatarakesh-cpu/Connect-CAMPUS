import mongoose from 'mongoose';
import { SCHEDULE_RUN_STATUSES } from '../config/constants.js';

const { Schema } = mongoose;

/**
 * One OCCURRENCE of a schedule (its execution history).
 * (schedule, occurrenceKey, revision) is unique — an edit starts a new revision, older runs stay as
 * history — and activation claims the run atomically
 * (pending → activating), so an occurrence is published at most once even if the job runs twice.
 *
 * status: pending → activating → active → expired
 *                              ↘ failed (nothing could be delivered / not allowed any more)
 *         pending → missed     (the whole window passed while the server was down)
 *         pending → cancelled  (schedule cancelled or edited)
 *         pending → skipped    (window already over when processed / no usable screen)
 */
const screenResultSchema = new Schema(
  {
    screen: { type: Schema.Types.ObjectId, ref: 'Screen', required: true },
    screenName: { type: String, default: '' },
    deliveryState: { type: String, default: null }, // last known state of the delivery
    publishingLog: { type: Schema.Types.ObjectId, ref: 'PublishingLog', default: null },
    skipped: { type: String, default: '' }, // reason the screen was skipped (maintenance …)
  },
  { _id: false },
);

const scheduleRunSchema = new Schema(
  {
    schedule: { type: Schema.Types.ObjectId, ref: 'Schedule', required: true },
    announcement: { type: Schema.Types.ObjectId, ref: 'Announcement', required: true },
    announcementTitle: { type: String, default: '' },
    revision: { type: Number, required: true },
    occurrenceKey: { type: String, required: true }, // YYYY-MM-DD of the occurrence start
    start: { type: Date, required: true },
    end: { type: Date, required: true },
    status: { type: String, enum: SCHEDULE_RUN_STATUSES, default: 'pending' },
    attemptId: { type: String, default: null },
    screens: { type: [screenResultSchema], default: [] },
    activatedAt: { type: Date, default: null },
    activatedLate: { type: Boolean, default: false }, // started after its start time (e.g. after a restart)
    expiredAt: { type: Date, default: null },
    failedAt: { type: Date, default: null },
    error: { type: String, maxlength: 1000, default: '' },
    errorCode: { type: String, maxlength: 60, default: '' },
  },
  { timestamps: true },
);

scheduleRunSchema.index({ schedule: 1, occurrenceKey: 1, revision: 1 }, { unique: true });
scheduleRunSchema.index({ schedule: 1, start: -1 });
scheduleRunSchema.index({ status: 1, start: 1 });
scheduleRunSchema.index({ start: 1, end: 1 });

export const ScheduleRun = mongoose.models.ScheduleRun || mongoose.model('ScheduleRun', scheduleRunSchema);
