import * as service from '../services/announcementService.js';
import { created, ok } from '../utils/apiResponse.js';
import { assertObjectId } from '../utils/validators.js';

// Thin HTTP layer: validation happens in middleware, rules live in announcementService.js.

// POST /api/announcements
export async function createAnnouncement(req, res) {
  return created(res, await service.createAnnouncement(req.user, req.body, req));
}

// GET /api/announcements
export async function listAnnouncements(req, res) {
  const { items, meta } = await service.listAnnouncements(req.user, req.validatedQuery);
  return ok(res, items, meta);
}

// GET /api/announcements/stats
export async function getAnnouncementStats(req, res) {
  return ok(res, await service.announcementStats(req.user));
}

// GET /api/announcements/history
export async function getAnnouncementActivity(req, res) {
  const { items, meta } = await service.announcementActivity(req.user, req.validatedQuery);
  return ok(res, items, meta);
}

// GET /api/announcements/:id
export async function getAnnouncement(req, res) {
  assertObjectId(req.params.id);
  return ok(res, await service.getAnnouncement(req.user, req.params.id));
}

// GET /api/announcements/:id/history
export async function getAnnouncementHistory(req, res) {
  assertObjectId(req.params.id);
  return ok(res, await service.announcementHistory(req.user, req.params.id));
}

// PUT /api/announcements/:id
export async function updateAnnouncement(req, res) {
  assertObjectId(req.params.id);
  return ok(res, await service.updateAnnouncement(req.user, req.params.id, req.body, req));
}

// DELETE /api/announcements/:id
export async function deleteAnnouncement(req, res) {
  assertObjectId(req.params.id);
  return ok(res, await service.deleteAnnouncement(req.user, req.params.id, req));
}

// POST /api/announcements/:id/submit
export async function submitAnnouncement(req, res) {
  assertObjectId(req.params.id);
  return ok(res, await service.submitAnnouncement(req.user, req.params.id, req));
}
