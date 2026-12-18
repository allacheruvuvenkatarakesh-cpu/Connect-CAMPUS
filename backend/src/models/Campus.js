import mongoose from 'mongoose';
import { isValidTimezone } from '../config/env.js';
import { softDeletePlugin } from './plugins/softDelete.js';

const { Schema } = mongoose;

const campusSchema = new Schema(
  {
    name: { type: String, required: true, trim: true, minlength: 2, maxlength: 150 },
    code: { type: String, required: true, trim: true, uppercase: true, match: [/^[A-Z0-9_-]{2,20}$/, 'Invalid campus code'] },
    address: { type: String, trim: true, maxlength: 300, default: '' },
    timezone: {
      type: String,
      required: true,
      default: 'Asia/Kolkata',
      validate: { validator: isValidTimezone, message: (p) => `"${p.value}" is not a valid IANA timezone` },
    },
    isActive: { type: Boolean, default: true },
    // Phase 5 branding shown on display pages
    displayName: { type: String, trim: true, maxlength: 120, default: '' },
    logo: { type: Schema.Types.ObjectId, ref: 'Media', default: null },
  },
  { timestamps: true },
);

campusSchema.index({ code: 1 }, { unique: true, partialFilterExpression: { isDeleted: false } });
campusSchema.plugin(softDeletePlugin);

export const Campus = mongoose.models.Campus || mongoose.model('Campus', campusSchema);
