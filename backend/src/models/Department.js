import mongoose from 'mongoose';
import { softDeletePlugin } from './plugins/softDelete.js';

const { Schema } = mongoose;

const departmentSchema = new Schema(
  {
    name: { type: String, required: true, trim: true, minlength: 2, maxlength: 150 },
    code: { type: String, required: true, trim: true, uppercase: true, match: [/^[A-Z0-9_-]{2,20}$/, 'Invalid department code'] },
    campus: { type: Schema.Types.ObjectId, ref: 'Campus', required: true },
    head: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true },
);

departmentSchema.index({ campus: 1, code: 1 }, { unique: true, partialFilterExpression: { isDeleted: false } });
departmentSchema.plugin(softDeletePlugin);

export const Department = mongoose.models.Department || mongoose.model('Department', departmentSchema);
