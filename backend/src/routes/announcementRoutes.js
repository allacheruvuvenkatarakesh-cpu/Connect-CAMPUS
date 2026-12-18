import { Router } from 'express';
import { PERMISSIONS as P } from '../config/permissions.js';
import {
  createAnnouncement,
  deleteAnnouncement,
  getAnnouncement,
  getAnnouncementActivity,
  getAnnouncementHistory,
  getAnnouncementStats,
  listAnnouncements,
  submitAnnouncement,
  updateAnnouncement,
} from '../controllers/announcementController.js';
import { authenticate } from '../middleware/authMiddleware.js';
import { requireDb } from '../middleware/requireDb.js';
import { requireAnyPermission, requirePermission } from '../middleware/roleMiddleware.js';
import { validateBody, validateQuery } from '../middleware/validationMiddleware.js';
import {
  createAnnouncementSchema,
  historyQuery,
  listAnnouncementsQuery,
  updateAnnouncementSchema,
} from '../validation/announcementSchemas.js';

/**
 * Layered checks on every route:
 *   1. authenticate            — valid JWT, active user
 *   2. requirePermission       — role may perform this kind of action at all
 *   3. validateBody/Query      — strict, sanitised input
 *   4. announcementService     — visibility, ownership, status and screen-assignment rules
 */
const router = Router();
router.use(requireDb, authenticate);

const canRead = requirePermission(P.ANN_READ_PUBLISHED); // every role has at least this
const canCreate = requireAnyPermission(P.ANN_CREATE, P.EMERGENCY_CREATE);
const canEdit = requireAnyPermission(P.ANN_EDIT_OWN_DRAFT, P.EMERGENCY_CREATE);
const canSubmit = requireAnyPermission(P.ANN_SUBMIT, P.EMERGENCY_CREATE);

router.get('/', canRead, validateQuery(listAnnouncementsQuery), listAnnouncements);
router.get('/stats', canRead, getAnnouncementStats);
router.get('/history', canRead, validateQuery(historyQuery), getAnnouncementActivity);
router.post('/', canCreate, validateBody(createAnnouncementSchema), createAnnouncement);

router.get('/:id', canRead, getAnnouncement);
router.get('/:id/history', canRead, getAnnouncementHistory);
router.put('/:id', canEdit, validateBody(updateAnnouncementSchema), updateAnnouncement);
router.delete('/:id', canEdit, deleteAnnouncement);
router.post('/:id/submit', canSubmit, submitAnnouncement);

export default router;
