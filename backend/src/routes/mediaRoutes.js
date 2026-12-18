import express, { Router } from 'express';
import { PERMISSIONS as P } from '../config/permissions.js';
import { authenticate } from '../middleware/authMiddleware.js';
import { requireDb } from '../middleware/requireDb.js';
import { requireAnyPermission } from '../middleware/roleMiddleware.js';
import { MAX_VIDEO_BYTES } from '../models/Media.js';
import { getMediaForUser, listMyMedia, resolveMediaFile, storeUpload } from '../services/mediaService.js';
import { ApiError } from '../utils/ApiError.js';
import { created, ok } from '../utils/apiResponse.js';
import { assertObjectId } from '../utils/validators.js';

/**
 * Media library.
 *   POST /api/media?purpose=announcement|logo   body = the raw file (Content-Type: image/png …)
 *                                               header X-File-Name: <url-encoded original name>
 *   GET  /api/media                             your uploads (signed URLs)
 *   GET  /api/media/:id                         metadata + signed URL (if you may see it)
 *   GET  /api/media/:id/file?exp=&sig=          the file (signed URL, or media on an active display)
 */
const router = Router();

// Accept any content type here; the service validates by magic bytes, not by this header.
const rawBody = express.raw({ type: () => true, limit: MAX_VIDEO_BYTES + 1024 });

router.post(
  '/',
  requireDb,
  authenticate,
  requireAnyPermission(P.ANN_CREATE, P.EMERGENCY_CREATE, P.SETTINGS_MANAGE),
  rawBody,
  async (req, res) => {
    let name = 'upload';
    try {
      name = decodeURIComponent(req.get('x-file-name') || 'upload');
    } catch {
      // keep default
    }
    const purpose = req.query.purpose === 'logo' ? 'logo' : 'announcement';
    const media = await storeUpload(req.user, { buffer: req.body, claimedType: req.get('content-type'), originalName: name, purpose }, req);
    return created(res, media);
  },
);

router.get('/', requireDb, authenticate, async (req, res) => {
  const kind = ['image', 'video'].includes(req.query.kind) ? req.query.kind : undefined;
  return ok(res, await listMyMedia(req.user, { kind }));
});

router.get('/:id', requireDb, authenticate, async (req, res) => {
  assertObjectId(req.params.id);
  return ok(res, await getMediaForUser(req.user, req.params.id));
});

router.get('/:id/file', requireDb, async (req, res, next) => {
  assertObjectId(req.params.id);
  const { media, file } = await resolveMediaFile(req.params.id, { exp: req.query.exp, sig: req.query.sig });
  res.set({
    'Content-Type': media.mimeType,
    'X-Content-Type-Options': 'nosniff',
    'Content-Security-Policy': "default-src 'none'; sandbox",
    'Cross-Origin-Resource-Policy': 'cross-origin', // display pages may run on another origin
    'Cache-Control': 'private, max-age=300',
  });
  return res.sendFile(file, { headers: { 'Content-Disposition': 'inline' } }, (err) => {
    if (err && !res.headersSent) next(ApiError.notFound('Media file is missing'));
  });
});

export default router;
