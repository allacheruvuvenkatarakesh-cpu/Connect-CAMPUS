import { Router } from 'express';
import { PERMISSIONS as P } from '../config/permissions.js';
import { approve, cancel, create, dashboard, getOne, list, publish, reject } from '../controllers/emergencyController.js';
import { authenticate } from '../middleware/authMiddleware.js';
import { requireDb } from '../middleware/requireDb.js';
import { requireAnyPermission, requirePermission } from '../middleware/roleMiddleware.js';
import { validateBody, validateQuery } from '../middleware/validationMiddleware.js';
import {
  approveEmergencySchema,
  cancelEmergencySchema,
  createEmergencySchema,
  listEmergencyQuery,
  rejectEmergencySchema,
} from '../validation/scheduleSchemas.js';

/**
 * Emergency alerts (Phase 6). Every action is re-checked in the service and audited.
 *   GET  /api/emergency               history (emergency:read)
 *   GET  /api/emergency/dashboard     live / pending / approved / recent
 *   POST /api/emergency               create          emergency:create    (Principal, Super Admin)
 *   GET  /api/emergency/:id           details + deliveries + history
 *   POST /api/emergency/:id/approve   authorise       emergency:authorize (Principal, authorised Super Admin)
 *   POST /api/emergency/:id/reject    reject          emergency:authorize
 *   POST /api/emergency/:id/publish   priority publish emergency:publish  (LED Operator, Principal, Super Admin)
 *   POST /api/emergency/:id/cancel    cancel          emergency:publish or :authorize (creator: own pending alert)
 */
const router = Router();
router.use(requireDb, authenticate);

const read = requireAnyPermission(P.EMERGENCY_READ, P.EMERGENCY_CREATE);

router.get('/', read, validateQuery(listEmergencyQuery), list);
router.get('/dashboard', read, dashboard);
router.post('/', requirePermission(P.EMERGENCY_CREATE), validateBody(createEmergencySchema), create);
router.get('/:id', read, getOne);
router.post('/:id/approve', requirePermission(P.EMERGENCY_AUTHORIZE), validateBody(approveEmergencySchema), approve);
router.post('/:id/reject', requirePermission(P.EMERGENCY_AUTHORIZE), validateBody(rejectEmergencySchema), reject);
router.post('/:id/publish', requirePermission(P.EMERGENCY_PUBLISH), publish);
router.post('/:id/cancel', requireAnyPermission(P.EMERGENCY_PUBLISH, P.EMERGENCY_AUTHORIZE, P.EMERGENCY_CREATE), validateBody(cancelEmergencySchema), cancel);

export default router;
