import mongoose from 'mongoose';
import { DELIVERY_STATE_VALUES, DELIVERY_STATES } from '../config/constants.js';

const { Schema } = mongoose;

/**
 * One document per (announcement × screen) publish attempt.
 * `state` only advances on evidence: e.g. "accepted_by_controller" requires an adapter-reported
 * acknowledgement, and "display_confirmed" requires a controller that supports confirmation.
 * Unlike other logs, state transitions are appended to `stateHistory` (the doc itself is updated).
 */
const stateEntrySchema = new Schema(
  {
    state: { type: String, enum: DELIVERY_STATE_VALUES, required: true },
    at: { type: Date, required: true, default: Date.now },
    detail: { type: String, maxlength: 500, default: '' },
  },
  { _id: false },
);

const publishingLogSchema = new Schema(
  {
    attemptId: { type: String, required: true }, // idempotency key shared with the gateway
    announcement: { type: Schema.Types.ObjectId, ref: 'Announcement', required: true },
    screen: { type: Schema.Types.ObjectId, ref: 'Screen', required: true },
    gateway: { type: Schema.Types.ObjectId, ref: 'Gateway', default: null },
    initiatedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null }, // null = scheduler
    trigger: { type: String, enum: ['manual', 'schedule', 'emergency', 'retry', 'restore'], default: 'manual' },
    isSimulated: { type: Boolean, required: true },
    displayContent: { type: Schema.Types.ObjectId, ref: 'DisplayContent', default: null },
    announcementTitle: { type: String, maxlength: 150, default: '' }, // snapshot for history
    adapter: { type: String, maxlength: 40, default: '' },
    state: { type: String, enum: DELIVERY_STATE_VALUES, default: DELIVERY_STATES.QUEUED },
    stateHistory: { type: [stateEntrySchema], default: () => [{ state: DELIVERY_STATES.QUEUED, at: new Date() }] },
    retryCount: { type: Number, default: 0, min: 0 },
    nextRetryAt: { type: Date, default: null },
    errorCode: { type: String, maxlength: 60, default: '' },
    errorMessage: { type: String, maxlength: 1000, default: '' },
    // Sanitized response summary from the adapter (never raw credentials).
    controllerResponse: { type: Schema.Types.Mixed, default: null },
    // Phase 6 links (for schedule/emergency history)
    schedule: { type: Schema.Types.ObjectId, ref: 'Schedule', default: null },
    scheduleRun: { type: Schema.Types.ObjectId, ref: 'ScheduleRun', default: null },
    emergencyAlert: { type: Schema.Types.ObjectId, ref: 'EmergencyAlert', default: null },
  },
  { timestamps: true },
);

publishingLogSchema.index({ attemptId: 1, screen: 1 }, { unique: true });
publishingLogSchema.index({ screen: 1, createdAt: -1 });
publishingLogSchema.index({ announcement: 1, createdAt: -1 });
publishingLogSchema.index({ state: 1, nextRetryAt: 1 });
publishingLogSchema.index({ gateway: 1, state: 1 });
publishingLogSchema.index({ createdAt: -1 });
publishingLogSchema.index({ scheduleRun: 1 });
publishingLogSchema.index({ emergencyAlert: 1, createdAt: -1 });

publishingLogSchema.methods.transition = function transition(state, detail = '') {
  if (!DELIVERY_STATE_VALUES.includes(state)) throw new Error(`Unknown delivery state "${state}"`);
  this.state = state;
  this.stateHistory.push({ state, at: new Date(), detail });
  return this;
};

export const PublishingLog = mongoose.models.PublishingLog || mongoose.model('PublishingLog', publishingLogSchema);
