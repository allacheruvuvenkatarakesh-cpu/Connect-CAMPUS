import { ApiError } from '../utils/ApiError.js';
import { stripMongoOperators } from '../utils/sanitize.js';

function toDetails(error) {
  return error.issues.map((i) => ({ field: i.path.join('.') || '(body)', message: i.message }));
}

/**
 * Validate and replace req.body with the parsed result of a zod schema.
 * Schemas are `.strict()`, so unexpected fields (e.g. "role" on a profile update,
 * "status" on an announcement) are rejected instead of silently ignored.
 */
export function validateBody(schema) {
  return (req, _res, next) => {
    const result = schema.safeParse(req.body ?? {});
    if (!result.success) {
      return next(new ApiError(400, 'VALIDATION_ERROR', 'Please correct the highlighted fields', toDetails(result.error)));
    }
    req.body = result.data;
    return next();
  };
}

/**
 * Validate query parameters. Express 5 makes req.query read-only, so the parsed values are
 * stored on req.validatedQuery instead.
 */
export function validateQuery(schema) {
  return (req, _res, next) => {
    const result = schema.safeParse(req.query ?? {});
    if (!result.success) {
      return next(new ApiError(400, 'VALIDATION_ERROR', 'Invalid query parameters', toDetails(result.error)));
    }
    req.validatedQuery = result.data;
    return next();
  };
}

/** Global guard: strip "$operator" and dotted keys from JSON bodies (NoSQL injection). */
export function sanitizeBody(req, _res, next) {
  if (req.body && typeof req.body === 'object') req.body = stripMongoOperators(req.body);
  next();
}
