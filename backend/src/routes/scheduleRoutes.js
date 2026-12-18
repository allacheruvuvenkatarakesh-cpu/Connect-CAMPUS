import { Router } from 'express';
import { PERMISSIONS as P } from '../config/permissions.js';
import { calendar, cancel, create, dashboard, getOne, list, preview, update } from '../controllers/scheduleController.js';
import { authenticate } from '../middleware/authMiddleware.js';
import { requireDb } from '../middleware/requireDb.js';
import { requirePermission } from '../middleware/roleMiddleware.js';
import { validateBody, validateQuery } from '../middleware/validationMiddleware.js';
import {
  calendarQuery,
  cancelScheduleSchema,
  createScheduleSchema,
  listSchedulesQuery,
  previewScheduleSchema,
  updateScheduleSchema,
} from '../validation/scheduleSchemas.js';

/**
 * Automatic scheduling (Phase 6).
 *   read   (schedules:read)   Super Admin, Principal, LED Operator; Staff see their own announcements' schedules
 *   manage (schedules:manage) Super Admin, LED Operator — and the announcement must be approved
 *
 *   GET    /api/schedules              list (view=upcoming|active|completed|cancelled|failed)
 *   GET    /api/schedules/dashboard    counts + upcoming / active / expired / failed
 *   GET    /api/schedules/calendar     occurrences between ?from and ?to (YYYY-MM-DD, ≤ 62 days)
 *   POST   /api/schedules/preview      validate + conflicts + next occurrences, saves nothing
 *   POST   /api/schedules              create
 *   GET    /api/schedules/:id          details, runs (history), deliveries, next occurrences
 *   PUT    /api/schedules/:id          edit (new revision; old jobs are discarded)
 *   DELETE /api/schedules/:id          cancel (history kept)
 */
const router = Router();
router.use(requireDb, authenticate);

const read = requirePermission(P.SCHEDULES_READ);
const manage = requirePermission(P.SCHEDULES_MANAGE);

router.get('/', read, validateQuery(listSchedulesQuery), list);
router.get('/dashboard', read, dashboard);
router.get('/calendar', read, validateQuery(calendarQuery), calendar);
router.post('/preview', manage, validateBody(previewScheduleSchema), preview);
router.post('/', manage, validateBody(createScheduleSchema), create);
router.get('/:id', read, getOne);
router.put('/:id', manage, validateBody(updateScheduleSchema), update);
router.delete('/:id', manage, validateBody(cancelScheduleSchema), cancel);

export default router;
