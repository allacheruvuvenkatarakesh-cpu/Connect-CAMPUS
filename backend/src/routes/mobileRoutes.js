import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { env } from '../config/env.js';
import { authenticate } from '../middleware/authMiddleware.js';
import { requireDb } from '../middleware/requireDb.js';
import { validateBody, validateQuery } from '../middleware/validationMiddleware.js';
import { mobileAnnouncement, mobileDashboard, mobileFeed, setAnnouncementState, syncAnnouncementStates } from '../services/mobileService.js';
import { ok } from '../utils/apiResponse.js';
import { assertObjectId } from '../utils/validators.js';
import { announcementStateSchema, announcementStateSyncSchema, mobileFeedQuery } from '../validation/mobileSchemas.js';

/**
 * /api/mobile — Phase 10 mobile app (every signed-in role; content filtered by the same
 * visibility rules as the web app, plus audience/department personalisation).
 *   GET  /dashboard                    personal summary, LIVE emergency alerts, role widgets
 *   GET  /announcements                feed: scope=for_me|all, category, department, search, saved, unread
 *   GET  /announcements/:id            details (+ LED delivery status when the user may see it)
 *   PUT  /announcements/:id/state      { read?, saved? }
 *   POST /announcements/state-sync     offline changes replayed when back online
 */
const router = Router();
router.use(requireDb, authenticate);
router.use(
  rateLimit({
    windowMs: 60_000,
    limit: env.mobileRateLimitPerMinute,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    skip: () => env.isTest,
    keyGenerator: (req) => `mobile:${req.user?.id ?? req.ip}`,
    message: { success: false, error: { code: 'RATE_LIMITED', message: 'Too many requests. Please wait a moment.' } },
  }),
);

router.get('/dashboard', async (req, res) => ok(res, await mobileDashboard(req.user)));

router.get('/announcements', validateQuery(mobileFeedQuery), async (req, res) => {
  const { items, meta } = await mobileFeed(req.user, req.validatedQuery);
  return ok(res, items, meta);
});

router.post('/announcements/state-sync', validateBody(announcementStateSyncSchema), async (req, res) => ok(res, await syncAnnouncementStates(req.user, req.body.changes)));

router.get('/announcements/:id', async (req, res) => {
  assertObjectId(req.params.id);
  return ok(res, await mobileAnnouncement(req.user, req.params.id));
});

router.put('/announcements/:id/state', validateBody(announcementStateSchema), async (req, res) => {
  assertObjectId(req.params.id);
  return ok(res, await setAnnouncementState(req.user, req.params.id, req.body));
});

export default router;
