import mongoose from 'mongoose';

const { Schema } = mongoose;

/** Phase 10: per-user read / saved state of an announcement (mobile feed). */
const announcementStateSchema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    announcement: { type: Schema.Types.ObjectId, ref: 'Announcement', required: true },
    readAt: { type: Date, default: null },
    savedAt: { type: Date, default: null },
  },
  { timestamps: true },
);

announcementStateSchema.index({ user: 1, announcement: 1 }, { unique: true });
announcementStateSchema.index({ user: 1, savedAt: -1 });

export const AnnouncementState = mongoose.models.AnnouncementState || mongoose.model('AnnouncementState', announcementStateSchema);
