import { isDbConnected } from '../config/db.js';
import { ApiError } from '../utils/ApiError.js';

/** Return 503 quickly instead of hanging when MongoDB is unavailable. */
export function requireDb(_req, _res, next) {
  if (!isDbConnected()) {
    return next(ApiError.unavailable('Database is not connected. Please try again shortly.'));
  }
  return next();
}
