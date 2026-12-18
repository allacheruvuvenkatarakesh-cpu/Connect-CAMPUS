import mongoose from 'mongoose';
import { ALLOWED_MEDIA_MIME, MEDIA_KINDS, MEDIA_PURPOSES } from '../config/constants.js';
import { softDeletePlugin } from './plugins/softDelete.js';

const { Schema } = mongoose;

export const MAX_IMAGE_BYTES = 10 * 1024 * 1024; // 10 MB
export const MAX_VIDEO_BYTES = 50 * 1024 * 1024; // 50 MB (uploaded in one request)

const mediaSchema = new Schema(
  {
    originalName: { type: String, required: true, trim: true, maxlength: 255 },
    // Server-generated random file name; never derived from user input.
    storedName: { type: String, required: true, match: [/^[a-f0-9]{32}\.[a-z0-9]{2,5}$/, 'Invalid stored name'] },
    mimeType: {
      type: String,
      required: true,
      enum: { values: Object.keys(ALLOWED_MEDIA_MIME), message: 'File type "{VALUE}" is not allowed' },
    },
    kind: { type: String, enum: MEDIA_KINDS, required: true },
    sizeBytes: { type: Number, required: true, min: 1 },
    checksumSha256: { type: String, required: true, match: /^[a-f0-9]{64}$/ },
    width: { type: Number, min: 1, default: null },
    height: { type: Number, min: 1, default: null },
    durationSeconds: { type: Number, min: 0, default: null },
    storage: {
      provider: { type: String, enum: ['local', 's3', 'cloudinary'], default: 'local' },
      // Private path/key — never exposed directly to clients.
      key: { type: String, required: true, select: false },
    },
    visibility: { type: String, enum: ['private', 'internal'], default: 'internal' },
    purpose: { type: String, enum: MEDIA_PURPOSES, default: 'announcement' },
    uploadedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    department: { type: Schema.Types.ObjectId, ref: 'Department', default: null },
  },
  { timestamps: true },
);

mediaSchema.index({ storedName: 1 }, { unique: true });
mediaSchema.index({ uploadedBy: 1, createdAt: -1 });
mediaSchema.index({ checksumSha256: 1 });

mediaSchema.pre('validate', function enforceKindAndSize() {
  const expectedKind = ALLOWED_MEDIA_MIME[this.mimeType];
  if (expectedKind && this.kind !== expectedKind) {
    this.invalidate('kind', `kind must be "${expectedKind}" for ${this.mimeType}`);
  }
  const limit = this.kind === 'video' ? MAX_VIDEO_BYTES : MAX_IMAGE_BYTES;
  if (this.sizeBytes > limit) {
    this.invalidate('sizeBytes', `File exceeds the ${Math.round(limit / 1024 / 1024)} MB limit for ${this.kind}`);
  }
});

mediaSchema.plugin(softDeletePlugin);

export const Media = mongoose.models.Media || mongoose.model('Media', mediaSchema);
