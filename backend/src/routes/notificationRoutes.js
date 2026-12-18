import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { env } from '../config/env.js';
import { authenticate } from '../middleware/authMiddleware.js';
import { requireDb } from '../middleware/requireDb.js';
import { validateBody, validateQuery } from '../middleware/validationMiddleware.js';
import { listNotifications, markAllRead, markRead, unreadCount } from '../services/notificationService.js';
import { getPreferences, listDevices, pushConfig, registerDevice, sendTestPush, unregisterDevice, updatePreferences } from '../services/pushService.js';
import { ok } from '../utils/apiResponse.js';
import { assertObjectId } from '../utils/validators.js';
import { notificationsQuery } from '../validation/approvalSchemas.js';
import { devicesQuery, preferencesSchema, registerDeviceSchema, unregisterDeviceSchema } from '../validation/mobileSchemas.js';

/**
 * Notification center — every signed-in user, own notifications and devices only.
 *   GET    /                       history (page, limit, unread, topic, type)
 *   GET    /unread-count
 *   PUT    /read-all               (POST kept for the Phase 4 web app)
 *   PUT    /:id/read               (POST kept for the Phase 4 web app)
 * Phase 10 — push notifications:
 *   GET    /push-config            provider, VAPID public key (public value), topics
 *   GET    /preferences            push preferences + language
 *   PUT    /preferences
 *   GET    /devices                own registered devices (never the subscription itself)
 *   POST   /register-device        { subscription, label?, platform?, language?, previousEndpoint? }
 *   DELETE /unregister-device      { endpoint } or { deviceId }
 *   POST   /test-push              send a test to own devices
 */
const router = Router();
router.use(requireDb, authenticate);

const perUser = (name, windowMs, limit, msg) =>
  rateLimit({
    windowMs,
    limit,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    skip: () => env.isTest,
    keyGenerator: (req) => `${name}:${req.user?.id ?? req.ip}`,
    message: { success: false, error: { code: 'RATE_LIMITED', message: msg } },
  });
const deviceLimiter = perUser('push-device', 3600_000, env.push.deviceRateLimitPerHour, 'Too many device registrations. Please try again later.');
const prefLimiter = perUser('push-prefs', 60_000, 30, 'Too many changes. Please wait a moment.');
const testLimiter = perUser('push-test', 3600_000, 5, 'You can send 5 test notifications per hour.');

router.get('/', validateQuery(notificationsQuery), async (req, res) => {
  const { items, meta } = await listNotifications(req.user, req.validatedQuery);
  return ok(res, items, meta);
});

router.get('/unread-count', async (req, res) => ok(res, { unread: await unreadCount(req.user) }));

const readAll = async (req, res) => ok(res, await markAllRead(req.user));
router.post('/read-all', readAll);
router.put('/read-all', readAll);

router.get('/push-config', (_req, res) => ok(res, pushConfig()));
router.get('/preferences', async (req, res) => ok(res, await getPreferences(req.user)));
router.put('/preferences', prefLimiter, validateBody(preferencesSchema), async (req, res) => ok(res, await updatePreferences(req.user, req.body, req)));

router.get('/devices', validateQuery(devicesQuery), async (req, res) => ok(res, await listDevices(req.user, req.validatedQuery)));
router.post('/register-device', deviceLimiter, validateBody(registerDeviceSchema), async (req, res) => {
  const result = await registerDevice(req.user, req.body, req);
  return ok(res, result, undefined, result.created ? 201 : 200);
});
router.delete('/unregister-device', deviceLimiter, validateBody(unregisterDeviceSchema), async (req, res) => ok(res, await unregisterDevice(req.user, req.body, req)));
router.post('/test-push', testLimiter, async (req, res) => ok(res, await sendTestPush(req.user, req)));

const readOne = async (req, res) => {
  assertObjectId(req.params.id);
  return ok(res, await markRead(req.user, req.params.id));
};
router.post('/:id/read', readOne);
router.put('/:id/read', readOne);

export default router;
