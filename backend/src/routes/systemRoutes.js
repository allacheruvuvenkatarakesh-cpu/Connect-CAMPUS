import { Router } from 'express';
import { PERMISSIONS as P } from '../config/permissions.js';
import { authenticate } from '../middleware/authMiddleware.js';
import { requireAnyPermission } from '../middleware/roleMiddleware.js';
import { systemStatus } from '../services/systemService.js';
import { ok } from '../utils/apiResponse.js';

/**
 * /api/system — Phase 11 monitoring.
 *   GET /status   database, background jobs, push delivery, gateways, deliveries + alerts
 *                 (audit:read — Super Admin, Principal). Needs a session, so it needs MongoDB:
 *                 use /api/health/ready for an unauthenticated database probe.
 */
const router = Router();
router.use(authenticate);
router.get('/status', requireAnyPermission(P.AUDIT_READ, P.SETTINGS_MANAGE), async (_req, res) => ok(res, await systemStatus()));
export default router;
