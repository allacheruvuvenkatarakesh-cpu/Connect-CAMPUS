import mongoose from 'mongoose';
import { env } from '../config/env.js';
import { redactUrl } from '../observability/logging.js';
import { ApiError } from '../utils/ApiError.js';
import { fail } from '../utils/apiResponse.js';

export function notFound(req, _res, next) {
  next(ApiError.notFound(`Route ${req.method} ${req.originalUrl} not found`));
}

export function errorHandler(err, req, res, _next) {
  if (err instanceof ApiError) {
    return fail(res, err.statusCode, err.code, err.message, err.details);
  }

  if (err instanceof mongoose.Error.ValidationError) {
    const details = Object.values(err.errors).map((e) => ({ field: e.path, message: e.message }));
    return fail(res, 400, 'VALIDATION_ERROR', 'Validation failed', details);
  }

  if (err instanceof mongoose.Error.CastError) {
    return fail(res, 400, 'BAD_REQUEST', `Invalid value for ${err.path}`);
  }

  if (err?.code === 11000) {
    const fields = Object.keys(err.keyValue || {});
    return fail(res, 409, 'DUPLICATE', `A record with this ${fields.join(', ') || 'value'} already exists`);
  }

  if (err?.type === 'entity.parse.failed') {
    return fail(res, 400, 'BAD_REQUEST', 'Malformed JSON body');
  }
  if (err?.type === 'entity.too.large') {
    return fail(res, 413, 'PAYLOAD_TOO_LARGE', 'Request body is too large');
  }

  if (err?.name === 'MongoServerSelectionError' || err?.name === 'MongoNetworkError') {
    return fail(res, 503, 'SERVICE_UNAVAILABLE', 'Database is unavailable');
  }

  // Phase 11: the request id ties this log line to the user's report; the URL is redacted.
  console.error('[error]', req.id || '-', req.method, redactUrl(req.originalUrl), err);
  return fail(
    res,
    500,
    'INTERNAL_ERROR',
    env.isProduction ? `Something went wrong (reference ${req.id || 'n/a'})` : err?.message || 'Unknown error',
  );
}
