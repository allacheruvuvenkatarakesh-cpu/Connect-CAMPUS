import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import mongoose from 'mongoose';
import { env } from '../config/env.js';
import { PERMISSIONS as P } from '../config/permissions.js';
import * as c from '../controllers/erpController.js';
import { authenticate } from '../middleware/authMiddleware.js';
import { requireDb } from '../middleware/requireDb.js';
import { requirePermission } from '../middleware/roleMiddleware.js';
import { validateBody, validateQuery } from '../middleware/validationMiddleware.js';
import { ApiError } from '../utils/ApiError.js';
import {
  createConnectionSchema,
  createDraftSchema,
  historyQuerySchema,
  ignoreSchema,
  recordsQuerySchema,
  syncSchema,
  testConnectionSchema,
  updateConnectionSchema,
} from '../validation/erpSchemas.js';

/**
 * /api/erp — Phase 8 ERP integration.
 *   erp:read   (Super Admin, Principal): dashboard, connections (no secrets), records, history
 *   erp:manage (Super Admin):            configure, test, sync, ignore records
 *   erp:manage + announcements:create:   turn a record into an announcement DRAFT
 * No route submits, approves or publishes anything.
 * Test and sync calls are rate limited per user (ERP_RATE_LIMIT_PER_MINUTE).
 */
const router = Router();

const actionLimiter = rateLimit({
  windowMs: 60_000,
  limit: env.erp.rateLimitPerMinute,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  keyGenerator: (req) => `erp:${req.user?.id ?? req.ip}`,
  message: { success: false, error: { code: 'RATE_LIMITED', message: `ERP request limit reached (${env.erp.rateLimitPerMinute} per minute). Please wait and try again.` } },
});

const validId = (req, _res, next) => (mongoose.isValidObjectId(req.params.id) ? next() : next(ApiError.notFound('Not found')));

const read = requirePermission(P.ERP_READ);
const manage = requirePermission(P.ERP_MANAGE);

router.use(requireDb, authenticate);

router.get('/dashboard', read, c.dashboard);
router.get('/connections', read, c.list);
router.get('/connections/:id', read, validId, c.get);
router.post('/connections', manage, validateBody(createConnectionSchema), c.create);
router.put('/connections/:id', manage, validId, validateBody(updateConnectionSchema), c.update);
router.delete('/connections/:id', manage, validId, c.archive);

router.post('/test-connection', manage, actionLimiter, validateBody(testConnectionSchema), c.test);
router.post('/sync', manage, actionLimiter, validateBody(syncSchema), c.sync);
router.get('/sync-history', read, validateQuery(historyQuerySchema), c.history);
router.get('/sync-history/:id', read, validId, c.historyItem);

router.get('/imported-records', read, validateQuery(recordsQuerySchema), c.records);
router.get('/records/:id', read, validId, c.record);
router.post('/records/:id/create-announcement', requirePermission(P.ERP_MANAGE, P.ANN_CREATE), validId, actionLimiter, validateBody(createDraftSchema), c.createAnnouncement);
router.post('/records/:id/ignore', manage, validId, validateBody(ignoreSchema), c.ignore);

export default router;
