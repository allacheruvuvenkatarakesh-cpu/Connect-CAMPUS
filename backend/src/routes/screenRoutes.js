import { Router } from 'express';
import { PERMISSIONS as P } from '../config/permissions.js';
import {
  createDisplayKey,
  createScreen,
  deleteDisplayKey,
  getMonitoringSummary,
  getScreen,
  getScreenHistory,
  getScreenStatus,
  listScreens,
  updateScreen,
} from '../controllers/screenController.js';
import { authenticate } from '../middleware/authMiddleware.js';
import { requireDb } from '../middleware/requireDb.js';
import { requireAnyPermission, requirePermission } from '../middleware/roleMiddleware.js';
import { validateBody, validateQuery } from '../middleware/validationMiddleware.js';
import { createScreenSchema, deliveriesQuery, hardwareUpdateSchema, listScreensQuery, updateScreenSchema } from '../validation/screenSchemas.js';
import { getHardware, updateHardware } from '../services/hardwareService.js';
import { ok } from '../utils/apiResponse.js';
import { assertObjectId } from '../utils/validators.js';

/**
 * LED screen management.
 *   read     screens:read     (Super Admin, Principal, Staff, LED Operator)
 *   monitor  screens:monitor  (Super Admin, Principal, LED Operator) or announcements:publish
 *   manage   screens:manage   (Super Admin only) — register/edit screens, display keys
 *   hardware hardware:manage  (Super Admin, LED Operator) — Phase 9 hardware discovery profile
 */
const router = Router();
router.use(requireDb, authenticate);

const canRead = requirePermission(P.SCREENS_READ);
const canMonitor = requireAnyPermission(P.SCREENS_MONITOR, P.ANN_PUBLISH);
const canManage = requirePermission(P.SCREENS_MANAGE);

router.get('/', canRead, validateQuery(listScreensQuery), listScreens);
router.get('/monitoring/summary', canMonitor, getMonitoringSummary);
router.post('/', canManage, validateBody(createScreenSchema), createScreen);
router.get('/:id', canRead, getScreen);
router.get('/:id/status', canRead, getScreenStatus);
router.get('/:id/history', canMonitor, validateQuery(deliveriesQuery), getScreenHistory);
router.put('/:id', canManage, validateBody(updateScreenSchema), updateScreen);
router.post('/:id/display-key', canManage, createDisplayKey);
router.delete('/:id/display-key', canManage, deleteDisplayKey);

// Phase 9: hardware discovery profile (facts about the physical controller; no secrets)
router.get('/:id/hardware', requireAnyPermission(P.SCREENS_MONITOR, P.HARDWARE_MANAGE), async (req, res) => {
  assertObjectId(req.params.id);
  return ok(res, await getHardware(req.params.id));
});
router.put('/:id/hardware', requirePermission(P.HARDWARE_MANAGE), validateBody(hardwareUpdateSchema), async (req, res) => {
  assertObjectId(req.params.id);
  return ok(res, await updateHardware(req.user, req.params.id, req.body, req));
});

export default router;
