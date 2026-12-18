import { Router } from 'express';
import { PERMISSIONS as P } from '../config/permissions.js';
import { approve, getHistory, getPending, getReview, getSummary, reject } from '../controllers/approvalController.js';
import { authenticate } from '../middleware/authMiddleware.js';
import { requireDb } from '../middleware/requireDb.js';
import { requirePermission } from '../middleware/roleMiddleware.js';
import { validateBody, validateQuery } from '../middleware/validationMiddleware.js';
import { approveSchema, historyQuery, pendingQuery, rejectSchema } from '../validation/approvalSchemas.js';

/**
 * Approval workflow. Every route requires `announcements:approve`, checked per USER:
 * the Principal always has it; a Super Admin only when explicitly authorised.
 * Staff, LED Operators, Viewers and unauthorised Super Admins get 403 on all of them.
 * Further rules (self-approval, status, expiry, emergency) are enforced in approvalService.
 * There are deliberately no PUT/DELETE routes: approval history cannot be modified.
 */
const router = Router();
router.use(requireDb, authenticate, requirePermission(P.ANN_APPROVE));

router.get('/summary', getSummary);
router.get('/pending', validateQuery(pendingQuery), getPending);
router.get('/history', validateQuery(historyQuery), getHistory);
router.get('/:id', getReview);
router.post('/:id/approve', validateBody(approveSchema), approve);
router.post('/:id/reject', validateBody(rejectSchema), reject);

export default router;
