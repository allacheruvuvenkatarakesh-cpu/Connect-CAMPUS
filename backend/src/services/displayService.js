import crypto from 'node:crypto';
import mongoose from 'mongoose';
import { env } from '../config/env.js';
import { Campus, DisplayContent, Screen } from '../models/index.js';
import { emitToMonitors } from '../socket/index.js';
import { ApiError } from '../utils/ApiError.js';
import { recordAudit } from './auditService.js';
import { TEMPLATE_PRESETS, buildPlaylist } from './displayPolicy.js';
import { signMediaUrl } from './mediaService.js';
import { tierOf } from './priorityQueueService.js';

/**
 * DISPLAY SERVICE — the simulated LED receivers.
 * Live display pages (/display/<slug>) connect to the Socket.IO namespace "/display".
 * They are BROWSER SIMULATIONS: a successful render there is reported as
 * "display confirmed (simulated)", never as a physical LED update.
 */

let displayNs = null;
const receivers = new Map(); // screenId → Set<socketId>  (per server process)

export const screenRoom = (id) => `screen:${String(id)}`;
export const hashKey = (key) => crypto.createHash('sha256').update(String(key)).digest('hex');

export function receiverCount(screenId) {
  return receivers.get(String(screenId))?.size || 0;
}

/** Find a screen by slug ("main-gate") or by id. */
export async function findScreenByIdent(ident, { withKey = false } = {}) {
  const value = String(ident || '').trim().toLowerCase();
  if (!value) return null;
  const filter = mongoose.isValidObjectId(value) && /^[a-f0-9]{24}$/.test(value) ? { _id: value } : { slug: value };
  const q = Screen.findOne({ ...filter, isActive: true }).populate({ path: 'campus', select: 'name timezone displayName logo' });
  if (withKey) q.select('+displayKeyHash');
  return q;
}

function keyMatches(screen, key) {
  if (!screen.displayKeyHash) return true; // no key configured for this screen
  if (typeof key !== 'string' || !key) return false;
  const a = Buffer.from(screen.displayKeyHash);
  const b = Buffer.from(hashKey(key));
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

// ------------------------------------------------------------------ feed

/** Signed media URL that stays valid until the content ends (max 7 days). */
function mediaUrlFor(content) {
  const id = content.snapshot?.media?.id;
  if (!id) return null;
  const until = content.endAt ? new Date(content.endAt).getTime() + 3600e3 : Date.now() + 24 * 3600e3;
  const ttl = Math.min(7 * 24 * 3600, Math.max(300, Math.floor((until - Date.now()) / 1000)));
  return signMediaUrl(id, ttl);
}

/** The payload a display renders for one content item (template preset + approved settings). */
export function toDisplayItem(c) {
  const preset = TEMPLATE_PRESETS[c.snapshot?.template] || {};
  const ds = c.snapshot?.displaySettings || {};
  return {
    id: String(c._id),
    announcementId: String(c.announcement?._id ?? c.announcement),
    title: c.snapshot.title,
    category: c.snapshot.category,
    priority: c.snapshot.priority,
    isEmergency: Boolean(c.snapshot.isEmergency),
    contentType: c.snapshot.contentType,
    text: c.snapshot.text,
    media: c.snapshot.media?.id ? { kind: c.snapshot.media.kind, mimeType: c.snapshot.media.mimeType, url: mediaUrlFor(c) } : null,
    template: c.snapshot.template || 'none',
    templateLabel: preset.label || null,
    templateAccent: preset.accent || null,
    displaySettings: {
      ...(preset.textColor ? { textColor: preset.textColor, backgroundColor: preset.backgroundColor, fontFamily: preset.fontFamily } : {}),
      ...ds, // the approved settings win over the template preset
    },
    startAt: c.startAt,
    endAt: c.endAt,
    publishedAt: c.publishedAt,
    // Phase 6: priority-queue inputs (the display page applies the same rules on its own clock)
    source: c.source || 'manual',
    sourceKey: c.sourceKey || 'manual',
    tier: tierOf(c),
    severity: c.snapshot.severity || null,
    scheduleId: c.schedule ? String(c.schedule) : null,
    schedulePriority: c.schedulePriority ?? null,
    conflictPolicy: c.conflictPolicy ?? null,
    emergencyAlertId: c.emergencyAlert ? String(c.emergencyAlert) : null,
  };
}

export async function getBranding() {
  const campus = await Campus.findOne({ isActive: true }).sort({ createdAt: 1 }).select('name displayName logo').lean();
  if (!campus) return { collegeName: '', logoUrl: null };
  return {
    collegeName: campus.displayName || campus.name,
    logoUrl: campus.logo ? signMediaUrl(campus.logo, 24 * 3600) : null,
  };
}

/** Everything a live display page needs. Public data only (approved & published content). */
export async function getDisplayFeed(screen, now = new Date()) {
  const items = await DisplayContent.find({ screen: screen._id, status: 'active' }).lean();
  const { nowPlaying, upcoming, emergencyOverride } = buildPlaylist(items, now);
  return {
    mode: 'simulation',
    screen: {
      id: String(screen._id),
      name: screen.name,
      code: screen.code,
      slug: screen.slug,
      screenType: screen.screenType,
      orientation: screen.orientation,
      dimensions: screen.dimensions,
      integrationMode: screen.integrationMode,
      isDemo: screen.isDemo,
      displayStatus: screen.displayStatus,
      building: screen.building,
      location: screen.location,
      timezone: screen.campus?.timezone || env.collegeTimezone,
    },
    branding: await getBranding(),
    // All active items (the page re-evaluates the windows every second, so scheduled content
    // starts and stops on time even while offline).
    playlist: [...nowPlaying, ...upcoming].map(toDisplayItem),
    nowPlayingIds: nowPlaying.map((c) => String(c._id)),
    emergencyOverride,
    serverTime: now.toISOString(),
  };
}

export async function getPublicFeed(ident, key) {
  const screen = await findScreenByIdent(ident, { withKey: true });
  if (!screen || !keyMatches(screen, key)) throw ApiError.notFound('Display not found');
  return getDisplayFeed(screen);
}

// ------------------------------------------------------------------ live receivers (Socket.IO)

async function markReceiver(screenId, online) {
  const now = new Date();
  const update = online ? { lastHeartbeatAt: now } : { lastDisconnectAt: now };
  // Only SIMULATED screens take connectivity from the browser receiver; hardware screens
  // get it from their gateway.
  await Screen.updateOne({ _id: screenId, integrationMode: 'simulated' }, { $set: update });
}

export function registerDisplayNamespace(io) {
  displayNs = io.of('/display');

  displayNs.use(async (socket, next) => {
    try {
      const { screen: ident, key } = socket.handshake.auth || {};
      const screen = await findScreenByIdent(ident, { withKey: true });
      if (!screen || !keyMatches(screen, key)) {
        const err = new Error('Display not found');
        err.data = { code: 'DISPLAY_NOT_FOUND' };
        return next(err);
      }
      socket.data.screenId = String(screen._id);
      socket.data.simulated = screen.integrationMode === 'simulated';
      return next();
    } catch {
      const err = new Error('Display error');
      err.data = { code: 'DISPLAY_ERROR' };
      return next(err);
    }
  });

  displayNs.on('connection', async (socket) => {
    const { screenId } = socket.data;
    socket.join(screenRoom(screenId));
    if (!receivers.has(screenId)) receivers.set(screenId, new Set());
    const set = receivers.get(screenId);
    const first = set.size === 0;
    set.add(socket.id);

    await markReceiver(screenId, true).catch(() => {});
    if (first) emitToMonitors('screen:online', { screenId, receivers: set.size, source: 'simulated-receiver', at: new Date().toISOString() });

    try {
      const screen = await findScreenByIdent(screenId);
      if (screen) socket.emit('display:sync', await getDisplayFeed(screen));
    } catch {
      // the page will retry over REST
    }

    socket.on('display:heartbeat', () => {
      markReceiver(screenId, true).catch(() => {});
    });

    socket.on('disconnect', async () => {
      set.delete(socket.id);
      if (set.size === 0) {
        receivers.delete(screenId);
        await markReceiver(screenId, false).catch(() => {});
        emitToMonitors('screen:offline', { screenId, source: 'simulated-receiver', at: new Date().toISOString() });
      }
    });
  });

  return displayNs;
}

/**
 * Send one content item to every open display page of a screen and collect acknowledgements.
 * Resolves { receivers, acks } — acks are what the pages reported after rendering.
 */
export function pushToScreen(screenId, item, timeoutMs = env.displayAckTimeoutMs) {
  const count = receiverCount(screenId);
  if (!displayNs || count === 0) return Promise.resolve({ receivers: 0, acks: [] });
  return new Promise((resolve) => {
    displayNs
      .to(screenRoom(screenId))
      .timeout(timeoutMs)
      .emit('display:content', item, (err, responses) => {
        resolve({ receivers: count, acks: Array.isArray(responses) ? responses : [], timedOut: Boolean(err) });
      });
  });
}

/** Re-send the full feed to every open display page of these screens (after remove/expire/schedule). */
export async function refreshScreens(screenIds) {
  if (!displayNs) return;
  const unique = [...new Set(screenIds.map(String))];
  for (const id of unique) {
    if (!receiverCount(id)) continue;
    const screen = await findScreenByIdent(id);
    if (screen) displayNs.to(screenRoom(id)).emit('display:sync', await getDisplayFeed(screen));
  }
}

// ------------------------------------------------------------------ branding & keys

export async function updateBranding(user, { collegeName, logoMediaId }, req) {
  const campus = await Campus.findOne({ isActive: true }).sort({ createdAt: 1 });
  if (!campus) throw ApiError.notFound('No campus configured');
  if (collegeName !== undefined) campus.displayName = collegeName;
  if (logoMediaId !== undefined) campus.logo = logoMediaId;
  await campus.save();
  await recordAudit(req, { action: 'display.branding_update', entityType: 'Campus', entityId: campus._id, message: 'Updated display branding' });
  const ids = (await Screen.find({ isActive: true }).select('_id').lean()).map((s) => s._id);
  await refreshScreens(ids);
  return getBranding();
}

/** Generate (or replace) the key a display page must present. Returned ONCE. */
export async function issueDisplayKey(screenId) {
  const key = `dk_${crypto.randomBytes(18).toString('base64url')}`;
  const res = await Screen.updateOne({ _id: screenId }, { $set: { displayKeyHash: hashKey(key), displayKeyPrefix: key.slice(0, 7) } });
  if (!res.matchedCount) throw ApiError.notFound('Screen not found');
  // Existing pages without the new key are disconnected.
  if (displayNs) displayNs.in(screenRoom(screenId)).disconnectSockets(true);
  return key;
}

export async function clearDisplayKey(screenId) {
  await Screen.updateOne({ _id: screenId }, { $set: { displayKeyHash: null, displayKeyPrefix: null } });
}
