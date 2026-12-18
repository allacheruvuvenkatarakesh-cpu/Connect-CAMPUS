import mongoose from 'mongoose';
import { ApiError } from './ApiError.js';

export function assertObjectId(value, name = 'id') {
  if (!mongoose.isValidObjectId(value) || String(new mongoose.Types.ObjectId(value)) !== String(value)) {
    throw ApiError.badRequest(`Invalid ${name}`);
  }
  return value;
}

/** Only allow known values for a query filter; ignore everything else. */
export function pickEnum(value, allowed) {
  return typeof value === 'string' && allowed.includes(value) ? value : undefined;
}
