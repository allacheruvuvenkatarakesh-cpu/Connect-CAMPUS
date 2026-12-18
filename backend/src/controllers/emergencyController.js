import {
  approveAlert,
  cancelAlert,
  createAlert,
  emergencyDashboard,
  getAlert,
  listAlerts,
  publishAlert,
  rejectAlert,
} from '../services/emergencyService.js';
import { created, ok } from '../utils/apiResponse.js';

// GET /api/emergency   (alert history, filterable)
export async function list(req, res) {
  const { items, meta } = await listAlerts(req.user, req.validatedQuery);
  return ok(res, items, meta);
}

// GET /api/emergency/dashboard
export async function dashboard(req, res) {
  return ok(res, await emergencyDashboard(req.user));
}

// POST /api/emergency
export async function create(req, res) {
  const result = await createAlert(req.user, req.body, req);
  return created(res, result);
}

// GET /api/emergency/:id
export async function getOne(req, res) {
  return ok(res, await getAlert(req.user, req.params.id));
}

// POST /api/emergency/:id/approve   { comment?, publishNow? }
export async function approve(req, res) {
  return ok(res, await approveAlert(req.user, req.params.id, req.body, req));
}

// POST /api/emergency/:id/reject   { reason }
export async function reject(req, res) {
  return ok(res, await rejectAlert(req.user, req.params.id, req.body, req));
}

// POST /api/emergency/:id/publish
export async function publish(req, res) {
  return ok(res, await publishAlert(req.user, req.params.id, req));
}

// POST /api/emergency/:id/cancel   { reason }
export async function cancel(req, res) {
  return ok(res, await cancelAlert(req.user, req.params.id, req.body, req));
}
