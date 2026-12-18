import { getBranding, getPublicFeed, updateBranding } from '../services/displayService.js';
import { listDeliveries, publishAnnouncement, removeDisplayContent, retryDelivery } from '../services/ledService.js';
import { ok } from '../utils/apiResponse.js';
import { assertObjectId } from '../utils/validators.js';

// GET /api/display/screens/:ident   (public — what a live display page shows; ?key= if the screen has one)
export async function getDisplayFeed(req, res) {
  const key = typeof req.query.key === 'string' ? req.query.key : undefined;
  res.set('Cache-Control', 'no-store');
  return ok(res, await getPublicFeed(req.params.ident, key));
}

// POST /api/display/publish   { announcementId, screenIds[] }
export async function publish(req, res) {
  return ok(res, await publishAnnouncement(req.user, req.body, req));
}

// GET /api/display/deliveries
export async function getDeliveries(req, res) {
  const { items, meta } = await listDeliveries(req.validatedQuery);
  return ok(res, items, meta);
}

// POST /api/display/deliveries/:id/retry
export async function retry(req, res) {
  assertObjectId(req.params.id);
  return ok(res, await retryDelivery(req.user, req.params.id, req));
}

// DELETE /api/display/content/:id   (stop showing an item on a screen)
export async function removeContent(req, res) {
  assertObjectId(req.params.id);
  return ok(res, await removeDisplayContent(req.user, req.params.id, req));
}

// GET /api/display/branding
export async function getBrandingHandler(_req, res) {
  return ok(res, await getBranding());
}

// PUT /api/display/branding
export async function putBranding(req, res) {
  return ok(res, await updateBranding(req.user, req.body, req));
}
