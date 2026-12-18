import { Router } from 'express';
import { PERMISSIONS as P } from '../config/permissions.js';
import { authenticate } from '../middleware/authMiddleware.js';
import { requireDb } from '../middleware/requireDb.js';
import { requireAnyPermission, requirePermission } from '../middleware/roleMiddleware.js';
import { validateBody } from '../middleware/validationMiddleware.js';
import { listGateways, recordHeartbeat, registerGateway, rotateGatewayKey, updateGateway, verifyGatewayKey } from '../services/gatewayService.js';
import { ApiError } from '../utils/ApiError.js';
import { created, ok } from '../utils/apiResponse.js';
import { assertObjectId } from '../utils/validators.js';
import { gatewayCreateSchema, gatewayTestSchema, gatewayUpdateSchema, heartbeatSchema } from '../validation/screenSchemas.js';
import { gatewayStatus, testGateway } from '../services/hardwareService.js';
import rateLimit from 'express-rate-limit';
import { env } from '../config/env.js';

/**
 * Gateways.
 *   GET  /gateways                       screens:monitor or announcements:publish
 *   POST /gateways                       screens:manage   → { gateway, apiKey }  (key shown ONCE)
 *   POST /gateways/register              alias of POST /gateways (Phase 1 API plan)
 *   PUT  /gateways/:id                   screens:manage
 *   POST /gateways/:id/rotate-key        screens:manage   → { gateway, apiKey }
 *   POST /gateways/:id/heartbeat         GATEWAY auth: header "X-Gateway-Key" (no user session)
 *   GET  /gateways/:id/status            screens:monitor or announcements:publish        (Phase 9)
 *   POST /gateways/:id/test-connection   hardware:manage or screens:manage, rate-limited (Phase 9)
 */
const router = Router();
router.use(requireDb);

// Gateway-authenticated (machine) route — must be declared before the user-auth routes below.
router.post('/:id/heartbeat', validateBody(heartbeatSchema), async (req, res) => {
  assertObjectId(req.params.id);
  const gw = await verifyGatewayKey(req.params.id, req.get('x-gateway-key'));
  if (!gw) throw new ApiError(401, 'GATEWAY_AUTH_FAILED', 'Invalid gateway credentials');
  return ok(res, await recordHeartbeat(gw, req.body));
});

router.get('/', authenticate, requireAnyPermission(P.SCREENS_MONITOR, P.ANN_PUBLISH), async (_req, res) => ok(res, await listGateways()));

const manage = [authenticate, requirePermission(P.SCREENS_MANAGE)];
const register = async (req, res) => created(res, await registerGateway(req.user, req.body, req));
router.post('/', ...manage, validateBody(gatewayCreateSchema), register);
router.post('/register', ...manage, validateBody(gatewayCreateSchema), register);
router.put('/:id', ...manage, validateBody(gatewayUpdateSchema), async (req, res) => {
  assertObjectId(req.params.id);
  return ok(res, await updateGateway(req.user, req.params.id, req.body, req));
});
// Phase 9: status (agent self-report, last communication, job counts) and connection test
router.get('/:id/status', authenticate, requireAnyPermission(P.SCREENS_MONITOR, P.ANN_PUBLISH), async (req, res) => {
  assertObjectId(req.params.id);
  return ok(res, await gatewayStatus(req.params.id));
});
const testLimiter = rateLimit({
  windowMs: 60_000,
  limit: env.ledRateLimitPerMinute,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  keyGenerator: (req) => `gwtest:${req.user?.id ?? req.ip}`,
  message: { success: false, error: { code: 'RATE_LIMITED', message: 'Too many connection tests. Please wait a minute.' } },
});
router.post('/:id/test-connection', authenticate, requireAnyPermission(P.HARDWARE_MANAGE, P.SCREENS_MANAGE), testLimiter, validateBody(gatewayTestSchema), async (req, res) => {
  assertObjectId(req.params.id);
  return ok(res, await testGateway(req.user, req.params.id, req.body, req));
});

router.post('/:id/rotate-key', ...manage, async (req, res) => {
  assertObjectId(req.params.id);
  return ok(res, await rotateGatewayKey(req.user, req.params.id, req));
});

export default router;
