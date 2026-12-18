import mongoose from 'mongoose';

const { Schema } = mongoose;

/**
 * Phase 10: one browser/phone registered for push notifications.
 * The push subscription (endpoint + keys) lets anyone who holds it send pushes to that device,
 * so it is stored ENCRYPTED (AES-256-GCM, utils/secretBox.js) and never returned by the API.
 * `endpointHash` (SHA-256) identifies the device without revealing the endpoint.
 */
const pushDeviceSchema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    provider: { type: String, enum: ['webpush'], default: 'webpush' },
    endpointHash: { type: String, required: true, unique: true },
    endpointHost: { type: String, maxlength: 200, default: '' }, // e.g. fcm.googleapis.com (not secret)
    subscription: {
      type: { iv: String, tag: String, data: String },
      select: false,
      required: true,
    },
    label: { type: String, trim: true, maxlength: 80, default: '' }, // "Chrome on Android"
    platform: { type: String, enum: ['android', 'ios', 'desktop', 'other'], default: 'other' },
    language: { type: String, enum: ['en', 'te'], default: 'en' },
    // Session generation at registration: when the user's sessions are revoked (password change,
    // "sign out everywhere") the device stops receiving pushes until registered again.
    tokenVersion: { type: Number, default: 0 },
    isActive: { type: Boolean, default: true },
    disabledReason: { type: String, maxlength: 60, default: '' }, // expired | unsubscribed | replaced | too_many_failures
    lastSeenAt: { type: Date, default: Date.now },
    lastSuccessAt: { type: Date, default: null },
    lastFailureAt: { type: Date, default: null },
    lastFailureCode: { type: String, maxlength: 40, default: '' },
    consecutiveFailures: { type: Number, default: 0 },
  },
  { timestamps: true },
);

pushDeviceSchema.index({ user: 1, isActive: 1 });

export const PushDevice = mongoose.models.PushDevice || mongoose.model('PushDevice', pushDeviceSchema);
