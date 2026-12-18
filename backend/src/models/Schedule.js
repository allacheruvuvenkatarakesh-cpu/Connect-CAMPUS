import mongoose from 'mongoose';
import {
  CONFLICT_POLICIES,
  DATE_YMD_REGEX,
  RECURRENCE_TYPES,
  RECURRENCE_UNITS,
  SCHEDULE_STATUSES,
  TIME_HHMM_REGEX,
} from '../config/constants.js';
import { isValidTimezone } from '../config/env.js';
import { scheduleConflict, scheduleProblems } from '../services/schedulePolicy.js';
import { softDeletePlugin } from './plugins/softDelete.js';

const { Schema } = mongoose;

/**
 * A SCHEDULE places an APPROVED announcement on chosen screens at set times (Phase 6).
 * Wall-clock values are stored as strings in `timezone` (default COLLEGE_TIMEZONE) and turned
 * into exact instants per occurrence by services/schedulePolicy.js — timezone-safe.
 *
 * Lifecycle: scheduled → active (an occurrence is live) → scheduled … → completed | cancelled
 * Each occurrence is recorded in ScheduleRun. Every edit bumps `revision`; jobs created for an
 * older revision are ignored, so edits never fire stale work.
 */
const changeSchema = new Schema(
  {
    at: { type: Date, required: true, default: Date.now },
    by: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    action: { type: String, required: true, maxlength: 40 }, // created | updated | cancelled | completed
    detail: { type: String, maxlength: 500, default: '' },
  },
  { _id: false },
);

const scheduleSchema = new Schema(
  {
    announcement: { type: Schema.Types.ObjectId, ref: 'Announcement', required: true },
    screens: {
      type: [{ type: Schema.Types.ObjectId, ref: 'Screen' }],
      validate: { validator: (v) => Array.isArray(v) && v.length > 0 && v.length <= 50, message: 'Choose 1–50 screens' },
    },
    timezone: {
      type: String,
      required: true,
      default: 'Asia/Kolkata',
      validate: { validator: isValidTimezone, message: (p) => `"${p.value}" is not a valid IANA timezone` },
    },
    startDate: { type: String, required: true, match: [DATE_YMD_REGEX, 'startDate must be YYYY-MM-DD'] },
    endDate: { type: String, required: true, match: [DATE_YMD_REGEX, 'endDate must be YYYY-MM-DD'] },
    startTime: { type: String, required: true, match: [TIME_HHMM_REGEX, 'startTime must be HH:mm'] },
    endTime: { type: String, required: true, match: [TIME_HHMM_REGEX, 'endTime must be HH:mm'] },
    recurrence: {
      type: { type: String, enum: RECURRENCE_TYPES, default: 'none' },
      daysOfWeek: [{ type: Number, min: 0, max: 6 }], // 0 = Sunday
      interval: { type: Number, min: 1, max: 52, default: 1 }, // custom only
      unit: { type: String, enum: RECURRENCE_UNITS, default: 'day' }, // custom only
      exceptDates: [{ type: String, match: DATE_YMD_REGEX }], // skipped dates (holidays)
    },
    priority: { type: Number, default: 50, min: 1, max: 100 },
    conflictPolicy: { type: String, enum: CONFLICT_POLICIES, default: 'exclusive' },
    notes: { type: String, maxlength: 500, default: '' },

    status: { type: String, enum: SCHEDULE_STATUSES, default: 'scheduled' },
    isActive: { type: Boolean, default: true }, // false once completed or cancelled (Phase 1 field)
    revision: { type: Number, default: 1, min: 1 },
    nextOccurrence: {
      key: { type: String, default: null },
      start: { type: Date, default: null },
      end: { type: Date, default: null },
    },
    currentRun: { type: Schema.Types.ObjectId, ref: 'ScheduleRun', default: null },
    lastRunStatus: { type: String, default: null },
    lastError: { type: String, maxlength: 1000, default: '' },
    failureCount: { type: Number, default: 0 },
    lastActivatedAt: { type: Date, default: null },
    lastExpiredAt: { type: Date, default: null },
    lastPlannedAt: { type: Date, default: null },

    createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    updatedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    cancelledBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    cancelledAt: { type: Date, default: null },
    cancelReason: { type: String, maxlength: 500, default: '' },
    changes: { type: [changeSchema], default: [] }, // append-only edit history
  },
  { timestamps: true },
);

scheduleSchema.index({ screens: 1, status: 1, startDate: 1, endDate: 1 });
scheduleSchema.index({ announcement: 1, status: 1 });
scheduleSchema.index({ status: 1, 'nextOccurrence.start': 1 });
scheduleSchema.index({ createdBy: 1, createdAt: -1 });

scheduleSchema.pre('validate', function validateShape() {
  if (!this.startDate || !this.endDate || !this.startTime || !this.endTime) return;
  for (const p of scheduleProblems(this.toObject())) this.invalidate(p.field, p.message);
});

/** Live schedules that would show at the same time as `candidate` on a shared screen. */
scheduleSchema.statics.findConflicts = async function findConflicts(candidate) {
  const others = await this.find({
    _id: { $ne: candidate._id },
    status: { $in: ['scheduled', 'active'] },
    screens: { $in: candidate.screens },
    startDate: { $lte: candidate.endDate },
    endDate: { $gte: candidate.startDate },
  })
    .populate({ path: 'announcement', select: 'title' })
    .populate({ path: 'screens', select: 'name code' })
    .lean();
  const out = [];
  for (const other of others) {
    const c = scheduleConflict(candidate, { ...other, screens: other.screens.map((s) => s._id) });
    if (c) out.push({ schedule: other, ...c });
  }
  return out;
};

scheduleSchema.plugin(softDeletePlugin);

export const Schedule = mongoose.models.Schedule || mongoose.model('Schedule', scheduleSchema);
