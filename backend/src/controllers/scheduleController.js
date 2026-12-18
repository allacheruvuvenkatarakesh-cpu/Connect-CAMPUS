import {
  cancelSchedule,
  createSchedule,
  getSchedule,
  listSchedules,
  previewConflicts,
  scheduleCalendar,
  scheduleDashboard,
  updateSchedule,
} from '../services/schedulerService.js';
import { created, ok } from '../utils/apiResponse.js';
import { assertObjectId } from '../utils/validators.js';

// GET /api/schedules
export async function list(req, res) {
  const { items, meta } = await listSchedules(req.user, req.validatedQuery);
  return ok(res, items, meta);
}

// GET /api/schedules/dashboard
export async function dashboard(req, res) {
  return ok(res, await scheduleDashboard(req.user));
}

// GET /api/schedules/calendar?from=YYYY-MM-DD&to=YYYY-MM-DD[&screen=]
export async function calendar(req, res) {
  return ok(res, await scheduleCalendar(req.user, req.validatedQuery));
}

// POST /api/schedules/preview   (conflict + occurrence preview, saves nothing)
export async function preview(req, res) {
  return ok(res, await previewConflicts(req.user, req.body));
}

// POST /api/schedules
export async function create(req, res) {
  return created(res, await createSchedule(req.user, req.body, req));
}

// GET /api/schedules/:id
export async function getOne(req, res) {
  return ok(res, await getSchedule(req.user, req.params.id));
}

// PUT /api/schedules/:id
export async function update(req, res) {
  assertObjectId(req.params.id);
  return ok(res, await updateSchedule(req.user, req.params.id, req.body, req));
}

// DELETE /api/schedules/:id   (cancels the schedule; its history is kept)
export async function cancel(req, res) {
  assertObjectId(req.params.id);
  const reason = req.body?.reason || (typeof req.query.reason === 'string' ? req.query.reason.slice(0, 500) : '');
  return ok(res, await cancelSchedule(req.user, req.params.id, { reason }, req));
}
