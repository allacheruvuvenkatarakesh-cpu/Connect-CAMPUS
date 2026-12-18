import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { ALLOWED_MEDIA_MIME } from '../config/constants.js';
import { env } from '../config/env.js';
import { PERMISSIONS as P, hasUserPermission } from '../config/permissions.js';
import { Announcement, Campus, DisplayContent, Media } from '../models/index.js';
import { MAX_IMAGE_BYTES, MAX_VIDEO_BYTES } from '../models/Media.js';
import { ApiError } from '../utils/ApiError.js';
import { canView } from './announcementPolicy.js';
import { recordAudit } from './auditService.js';
import { sniffMediaType } from './displayPolicy.js';

const EXT = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/gif': 'gif', 'image/webp': 'webp', 'video/mp4': 'mp4', 'video/webm': 'webm' };

export const uploadRoot = () => path.resolve(env.uploadDir);

// ------------------------------------------------------------------ signed URLs
/**
 * Browsers load <img>/<video> without an Authorization header, so media is served through
 * short-lived HMAC-signed URLs: /api/media/:id/file?exp=<unix>&sig=<hmac>.
 */
function signature(id, exp) {
  return crypto.createHmac('sha256', `${env.jwtSecret}:media`).update(`${id}.${exp}`).digest('base64url');
}

export function signMediaUrl(id, ttlSeconds = env.mediaUrlTtlSeconds) {
  if (!id) return null;
  const exp = Math.floor(Date.now() / 1000) + Math.max(60, Math.floor(ttlSeconds));
  return `/api/media/${String(id)}/file?exp=${exp}&sig=${signature(String(id), exp)}`;
}

export function verifyMediaSignature(id, exp, sig) {
  const e = Number(exp);
  if (!Number.isInteger(e) || e < Math.floor(Date.now() / 1000) || typeof sig !== 'string') return false;
  const expected = Buffer.from(signature(String(id), e));
  const given = Buffer.from(sig);
  return expected.length === given.length && crypto.timingSafeEqual(expected, given);
}

export function toMediaDTO(m, { ttlSeconds } = {}) {
  return {
    _id: m._id,
    originalName: m.originalName,
    mimeType: m.mimeType,
    kind: m.kind,
    sizeBytes: m.sizeBytes,
    purpose: m.purpose,
    createdAt: m.createdAt,
    url: signMediaUrl(m._id, ttlSeconds),
  };
}

// ------------------------------------------------------------------ upload
/**
 * Store an uploaded file after validating it by its CONTENT (magic bytes), not by the name or
 * the Content-Type the client claims. Only PNG/JPEG/GIF/WebP images and MP4/WebM videos.
 */
export async function storeUpload(user, { buffer, claimedType, originalName, purpose = 'announcement' }, req) {
  if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
    throw new ApiError(400, 'EMPTY_UPLOAD', 'No file received. Send the file as the request body.');
  }
  const mimeType = sniffMediaType(buffer);
  if (!mimeType || !ALLOWED_MEDIA_MIME[mimeType]) {
    await recordAudit(req, { action: 'media.upload', entityType: 'Media', outcome: 'denied', message: `Rejected file "${originalName}" (not an allowed image/video)` });
    throw new ApiError(415, 'UNSUPPORTED_MEDIA', 'Only PNG, JPEG, GIF or WebP images and MP4 or WebM videos are allowed');
  }
  const claimed = String(claimedType || '').split(';')[0].trim().toLowerCase();
  if (claimed && claimed !== 'application/octet-stream' && claimed !== mimeType) {
    throw new ApiError(400, 'MEDIA_TYPE_MISMATCH', `The file content is ${mimeType}, but it was sent as ${claimed}`);
  }
  const kind = ALLOWED_MEDIA_MIME[mimeType];
  const limit = kind === 'video' ? MAX_VIDEO_BYTES : MAX_IMAGE_BYTES;
  if (buffer.length > limit) {
    throw new ApiError(413, 'FILE_TOO_LARGE', `${kind === 'video' ? 'Videos' : 'Images'} can be at most ${Math.round(limit / 1048576)} MB`);
  }
  if (purpose === 'logo' && (kind !== 'image' || !hasUserPermission(user, P.SETTINGS_MANAGE))) {
    throw new ApiError(403, 'FORBIDDEN', 'Only administrators can upload the college logo (images only)');
  }

  const storedName = `${crypto.randomBytes(16).toString('hex')}.${EXT[mimeType]}`;
  const dir = uploadRoot();
  await fs.mkdir(dir, { recursive: true });
  const fullPath = path.join(dir, storedName);
  await fs.writeFile(fullPath, buffer, { flag: 'wx' });

  try {
    const media = await Media.create({
      originalName: String(originalName || `upload.${EXT[mimeType]}`).replace(/[^\w.\- ()]/g, '_').slice(0, 255),
      storedName,
      mimeType,
      kind,
      sizeBytes: buffer.length,
      checksumSha256: crypto.createHash('sha256').update(buffer).digest('hex'),
      storage: { provider: 'local', key: storedName },
      uploadedBy: user.id,
      department: user.department || null,
      purpose,
    });
    await recordAudit(req, { action: 'media.upload', entityType: 'Media', entityId: media._id, message: `Uploaded ${kind} "${media.originalName}" (${Math.round(buffer.length / 1024)} KB)` });
    return toMediaDTO(media);
  } catch (err) {
    await fs.unlink(fullPath).catch(() => {});
    throw err;
  }
}

// ------------------------------------------------------------------ access
/** May this signed-in user use/see this media? (uploader, publishers, admins, or via a visible announcement) */
export async function userCanAccessMedia(user, media) {
  if (!user || !media) return false;
  if (String(media.uploadedBy) === String(user.id)) return true;
  if (media.purpose === 'logo') return true;
  if ([P.ANN_READ_ALL, P.ANN_PUBLISH, P.SETTINGS_MANAGE].some((p) => hasUserPermission(user, p))) return true;
  const anns = await Announcement.find({ 'content.media': media._id }).select('status createdBy').lean();
  return anns.some((a) => canView(user, a));
}

/** Media anyone may load: the college logo, or media on an ACTIVE display. */
export async function isPubliclyDisplayed(mediaId) {
  const [onScreen, logo] = await Promise.all([
    DisplayContent.exists({ 'snapshot.media.id': mediaId, status: 'active' }),
    Campus.exists({ logo: mediaId }),
  ]);
  return Boolean(onScreen || logo);
}

export async function getMediaForUser(user, id) {
  const media = await Media.findById(id);
  if (!media || !(await userCanAccessMedia(user, media))) throw ApiError.notFound('Media not found');
  return toMediaDTO(media);
}

export async function listMyMedia(user, { kind }) {
  const filter = { uploadedBy: user.id, ...(kind ? { kind } : {}) };
  const items = await Media.find(filter).sort({ createdAt: -1 }).limit(50);
  return items.map((m) => toMediaDTO(m));
}

/** Resolve a file for download; throws 404 for anything not allowed (never reveals existence). */
export async function resolveMediaFile(id, { exp, sig }) {
  const media = await Media.findById(id).select('+storage.key');
  if (!media) throw ApiError.notFound('Media not found');
  const allowed = verifyMediaSignature(id, exp, sig) || (await isPubliclyDisplayed(media._id));
  if (!allowed) throw ApiError.notFound('Media not found');
  const file = path.join(uploadRoot(), path.basename(media.storage.key));
  return { media, file };
}

/** Validate that `mediaId` can be attached to an announcement of `contentType` by this user. */
export async function assertAttachableMedia(user, mediaId, contentType) {
  const media = await Media.findById(mediaId).lean();
  if (!media) throw new ApiError(400, 'VALIDATION_ERROR', 'Media not found', [{ field: 'content.media', message: 'Upload the file again' }]);
  if (String(media.uploadedBy) !== String(user.id) && !hasUserPermission(user, P.ANN_READ_ALL)) {
    throw new ApiError(403, 'FORBIDDEN', 'You can only attach media you uploaded', [{ field: 'content.media', message: 'Not your upload' }]);
  }
  const expected = contentType === 'video' ? 'video' : 'image';
  if (media.kind !== expected) {
    throw new ApiError(400, 'VALIDATION_ERROR', `This ${media.kind} cannot be used for ${contentType} content`, [
      { field: 'content.media', message: `Choose a ${expected}` },
    ]);
  }
  return media;
}
