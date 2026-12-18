import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { env } from '../config/env.js';
import { PERMISSIONS as P } from '../config/permissions.js';
import { authenticate } from '../middleware/authMiddleware.js';
import { requireDb } from '../middleware/requireDb.js';
import { requireAnyPermission, requirePermission } from '../middleware/roleMiddleware.js';
import { validateBody, validateQuery } from '../middleware/validationMiddleware.js';
import { createJobs, getJob, listJobs, operatorSummary, retryJob } from '../services/ledJobService.js';
import { ok } from '../utils/apiResponse.js';
import { assertObjectId } from '../utils/validators.js';
import { ledJobCreateSchema, ledJobsQuery } from '../validation/screenSchemas.js';

/**
 * /api/led — Phase 9 LED jobs (an LED job = one delivery of an APPROVED announcement to one screen;
 * stored as the Phase 5 PublishingLog). /api/display/publish and /api/display/deliveries remain as
 * the Phase 5 names for the same workflow.
 *   GET  /summary          operator dashboard data            screens:monitor | announcements:publish
 *   GET  /jobs             list (filters, pending=true)       screens:monitor | announcements:publish
 *   GET  /jobs/:id         job + evidence history             screens:monitor | announcements:publish
 *   POST /jobs             create jobs (approved only)        announcements:publish, rate-limited
 *   POST /jobs/:id/retry   retry failed/unknown (limited)     announcements:publish, rate-limited
 */
const router = Router();
router.use(requireDb, authenticate);

const canView = requireAnyPermission(P.SCREENS_MONITOR, P.ANN_PUBLISH);
const canPublish = requirePermission(P.ANN_PUBLISH);
const limiter = rateLimit({
  windowMs: 60_000,
  limit: env.ledRateLimitPerMinute,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  keyGenerator: (req) => `led:${req.user?.id ?? req.ip}`,
  message: { success: false, error: { code: 'RATE_LIMITED', message: `Too many LED job requests (${env.ledRateLimitPerMinute} per minute). Please wait.` } },
});

router.get('/summary', canView, async (_req, res) => ok(res, await operatorSummary()));
router.get('/jobs', canView, validateQuery(ledJobsQuery), async (req, res) => {
  const { items, meta } = await listJobs(req.validatedQuery);
  return ok(res, items, meta);
});
router.get('/jobs/:id', canView, async (req, res) => {
  assertObjectId(req.params.id);
  return ok(res, await getJob(req.params.id));
});
router.post('/jobs', canPublish, limiter, validateBody(ledJobCreateSchema), async (req, res) => {
  const result = await createJobs(req.user, req.body, req);
  return ok(res, result, undefined, result.duplicate ? 200 : 201);
});
router.post('/jobs/:id/retry', canPublish, limiter, async (req, res) => {
  assertObjectId(req.params.id);
  return ok(res, await retryJob(req.user, req.params.id, req));
});

export default router;
