import mongoose from 'mongoose';

const { Schema } = mongoose;

/**
 * Refresh tokens are random opaque strings; only their SHA-256 hash is stored.
 * Every refresh rotates the token. All tokens descended from one login share a `family`:
 * if an already-rotated token is presented again (outside a short grace window) the whole
 * family is revoked, because that means the token was copied (reuse detection).
 */
const refreshTokenSchema = new Schema(
  {
    tokenHash: { type: String, required: true },
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    family: { type: String, required: true },
    expiresAt: { type: Date, required: true },
    revokedAt: { type: Date, default: null },
    revokedReason: {
      type: String,
      enum: [null, 'rotated', 'logout', 'logout_all', 'password_changed', 'reuse_detected', 'admin_action', 'user_disabled'],
      default: null,
    },
    replacedByHash: { type: String, default: null },
    createdByIp: { type: String, default: null },
    userAgent: { type: String, maxlength: 300, default: null },
  },
  { timestamps: true },
);

refreshTokenSchema.index({ tokenHash: 1 }, { unique: true });
refreshTokenSchema.index({ user: 1, revokedAt: 1 });
refreshTokenSchema.index({ family: 1 });
// MongoDB deletes documents automatically once expiresAt has passed.
refreshTokenSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const RefreshToken = mongoose.models.RefreshToken || mongoose.model('RefreshToken', refreshTokenSchema);
