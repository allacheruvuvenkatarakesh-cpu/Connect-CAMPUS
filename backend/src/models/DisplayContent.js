import mongoose from 'mongoose';
import { CONFLICT_POLICIES, CONTENT_TYPES, DISPLAY_CONTENT_STATUSES, DISPLAY_SOURCES, PRIORITIES, SEVERITIES, TEMPLATES } from '../config/constants.js';

const { Schema } = mongoose;

/**
 * What one screen should display for one approved announcement.
 * Created only by the publishing service (LED Operator / Super Admin) from an APPROVED
 * announcement. `snapshot` freezes the approved content at publish time, so what screens show is
 * exactly what the Principal approved.
 *
 * status: active → superseded (re-published) | removed (operator stopped it) | expired (window ended)
 * The live display page builds its playlist from `active` items (see displayPolicy.buildPlaylist).
 */
const snapshotSchema = new Schema(
  {
    title: { type: String, required: true },
    category: { type: String, required: true },
    priority: { type: String, enum: PRIORITIES, default: 'normal' },
    isEmergency: { type: Boolean, default: false },
    severity: { type: String, enum: [...SEVERITIES, null], default: null }, // emergency alerts
    contentType: { type: String, enum: CONTENT_TYPES, required: true },
    text: { type: String, default: '' },
    media: {
      id: { type: Schema.Types.ObjectId, ref: 'Media', default: null },
      kind: { type: String, enum: ['image', 'video', null], default: null },
      mimeType: { type: String, default: null },
    },
    template: { type: String, enum: TEMPLATES, default: 'none' },
    displaySettings: { type: Schema.Types.Mixed, default: {} },
  },
  { _id: false },
);

const displayContentSchema = new Schema(
  {
    announcement: { type: Schema.Types.ObjectId, ref: 'Announcement', required: true },
    screen: { type: Schema.Types.ObjectId, ref: 'Screen', required: true },
    snapshot: { type: snapshotSchema, required: true },
    startAt: { type: Date, default: null },
    endAt: { type: Date, default: null },
    status: { type: String, enum: DISPLAY_CONTENT_STATUSES, default: 'active' },
    isSimulated: { type: Boolean, required: true },
    publishedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    publishedAt: { type: Date, required: true, default: Date.now },
    lastAttemptId: { type: String, default: null },
    lastPublishingLog: { type: Schema.Types.ObjectId, ref: 'PublishingLog', default: null },
    removedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    removedAt: { type: Date, default: null },
    endedAt: { type: Date, default: null },

    // Phase 6: where this item came from (priority queue input)
    source: { type: String, enum: DISPLAY_SOURCES, default: 'manual' },
    // One active copy per (announcement, screen, sourceKey): "manual", "schedule:<id>", "emergency:<id>",
    // so a manual publish, a schedule and an emergency never overwrite each other.
    sourceKey: { type: String, default: 'manual', maxlength: 80 },
    schedule: { type: Schema.Types.ObjectId, ref: 'Schedule', default: null },
    scheduleRun: { type: Schema.Types.ObjectId, ref: 'ScheduleRun', default: null },
    occurrenceKey: { type: String, default: null },
    schedulePriority: { type: Number, default: null },
    conflictPolicy: { type: String, enum: [...CONFLICT_POLICIES, null], default: null },
    emergencyAlert: { type: Schema.Types.ObjectId, ref: 'EmergencyAlert', default: null },
  },
  { timestamps: true },
);

displayContentSchema.index({ screen: 1, status: 1, startAt: 1, endAt: 1 });
displayContentSchema.index({ announcement: 1, status: 1 });
// At most one ACTIVE copy of an announcement per screen PER SOURCE (Phase 6; the Phase 5 index
// on { announcement, screen } is dropped by scripts/migrate-phase6.js).
displayContentSchema.index(
  { announcement: 1, screen: 1, sourceKey: 1 },
  { unique: true, partialFilterExpression: { status: 'active' }, name: 'active_per_source' },
);
displayContentSchema.index({ schedule: 1, status: 1 });
displayContentSchema.index({ emergencyAlert: 1, status: 1 });
displayContentSchema.index({ 'snapshot.media.id': 1, status: 1 });

displayContentSchema.pre('validate', function validateContent() {
  const media = this.snapshot?.contentType === 'image' || this.snapshot?.contentType === 'video';
  if (media && !this.snapshot?.media?.id) this.invalidate('snapshot.media', 'Media is required for image/video content');
  if (!media && !this.snapshot?.text) this.invalidate('snapshot.text', 'Text is required for text content');
  if (this.startAt && this.endAt && this.endAt <= this.startAt) this.invalidate('endAt', 'endAt must be after startAt');
});

export const DisplayContent = mongoose.models.DisplayContent || mongoose.model('DisplayContent', displayContentSchema);
