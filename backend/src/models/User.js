import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import { PUSH_TOPICS, ROLE_VALUES, ROLES, UI_LANGUAGES } from '../config/constants.js';
import { softDeletePlugin } from './plugins/softDelete.js';

const { Schema } = mongoose;
const BCRYPT_ROUNDS = 12;

// Phase 10: push notification preferences (in-app notification history is always kept).
const topicsShape = Object.fromEntries(PUSH_TOPICS.map((t) => [t, { type: Boolean, default: true }]));
const notificationPreferencesSchema = new Schema(
  {
    pushEnabled: { type: Boolean, default: true },
    topics: { type: new Schema(topicsShape, { _id: false }), default: () => ({}) },
    // Non-emergency pushes are held back (kept in the notification center) during quiet hours.
    quietHours: {
      enabled: { type: Boolean, default: false },
      start: { type: String, default: '22:00' }, // HH:mm, college timezone
      end: { type: String, default: '07:00' },
    },
    updatedAt: { type: Date, default: null },
  },
  { _id: false },
);

const userSchema = new Schema(
  {
    name: { type: String, required: true, trim: true, minlength: 2, maxlength: 100 },
    email: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      maxlength: 254,
      match: [/^[^\s@]+@[^\s@]+\.[^\s@]+$/, 'Invalid email address'],
    },
    passwordHash: { type: String, required: true, select: false },
    role: { type: String, enum: ROLE_VALUES, default: ROLES.VIEWER, required: true },
    campus: { type: Schema.Types.ObjectId, ref: 'Campus', default: null },
    department: { type: Schema.Types.ObjectId, ref: 'Department', default: null },
    phone: { type: String, trim: true, maxlength: 20, default: '' },
    isActive: { type: Boolean, default: true },
    // Set when an admin creates the account or resets the password; the user must choose
    // their own password before using anything else.
    mustChangePassword: { type: Boolean, default: false },
    // Phase 4: a Super Admin may approve announcements only when this is explicitly enabled
    // by ANOTHER Super Admin. Ignored for other roles (Principal always may approve).
    canApproveAnnouncements: { type: Boolean, default: false },
    lastLoginAt: { type: Date, default: null },
    passwordChangedAt: { type: Date, default: null },
    // Incrementing this invalidates all existing sessions/refresh tokens (Phase 2).
    tokenVersion: { type: Number, default: 0 },
    passwordResetTokenHash: { type: String, select: false, default: null },
    passwordResetExpiresAt: { type: Date, select: false, default: null },
    failedLoginAttempts: { type: Number, default: 0, select: false },
    lockUntil: { type: Date, default: null, select: false },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    // Phase 10: mobile app
    preferredLanguage: { type: String, enum: UI_LANGUAGES, default: 'en' },
    notificationPreferences: { type: notificationPreferencesSchema, default: () => ({}) },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        delete ret.passwordHash;
        delete ret.passwordResetTokenHash;
        delete ret.passwordResetExpiresAt;
        delete ret.failedLoginAttempts;
        delete ret.lockUntil;
        delete ret.__v;
        return ret;
      },
    },
  },
);

// Unique among non-deleted users (a deleted account's email can be reused).
userSchema.index({ email: 1 }, { unique: true, partialFilterExpression: { isDeleted: false } });
userSchema.index({ role: 1, isActive: 1 });
userSchema.index({ department: 1 });

// Policy (length, complexity) is enforced in controllers via utils/passwordPolicy.js.
// This guard only protects against hashing obviously invalid input.
userSchema.statics.hashPassword = function hashPassword(plain) {
  if (typeof plain !== 'string' || plain.length < 1 || Buffer.byteLength(plain, 'utf8') > 72) {
    throw new Error('Password must be between 1 and 72 bytes');
  }
  return bcrypt.hash(plain, BCRYPT_ROUNDS);
};

export { BCRYPT_ROUNDS };

userSchema.methods.comparePassword = function comparePassword(plain) {
  if (!this.passwordHash) throw new Error('passwordHash not selected; query with .select("+passwordHash")');
  return bcrypt.compare(plain, this.passwordHash);
};

userSchema.plugin(softDeletePlugin);

export const User = mongoose.models.User || mongoose.model('User', userSchema);
