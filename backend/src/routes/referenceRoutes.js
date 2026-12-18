import { Router } from 'express';
import { authenticate } from '../middleware/authMiddleware.js';
import { requireDb } from '../middleware/requireDb.js';
import { Campus, Department } from '../models/index.js';
import { ok } from '../utils/apiResponse.js';

/**
 * Read-only reference data for forms (any signed-in user).
 * Middleware is applied PER ROUTE: this router is mounted at "/", so a router-wide
 * authenticate would turn every unknown URL into 401 instead of 404.
 */
const router = Router();
const signedIn = [requireDb, authenticate];

router.get('/campuses', ...signedIn, async (_req, res) => {
  const items = await Campus.find({ isActive: true }).select('name code timezone displayName').sort({ name: 1 }).lean();
  return ok(res, items);
});

router.get('/departments', ...signedIn, async (_req, res) => {
  const items = await Department.find({ isActive: true }).select('name code campus').sort({ code: 1 }).lean();
  return ok(res, items);
});

export default router;
