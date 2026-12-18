import { env } from '../config/env.js';
import { ANNOUNCEMENT_STATUS, PRIORITY_WEIGHT } from '../config/constants.js';
import { Announcement, Screen } from '../models/index.js';
import { ApiError } from '../utils/ApiError.js';
import { ok } from '../utils/apiResponse.js';
import { assertObjectId } from '../utils/validators.js';

/**
 * Content feed for the BROWSER LED SIMULATOR only.
 * Only screens with integrationMode "simulated" are served here, so a simulator tab can never be
 * mistaken for a real hardware delivery path.
 */
export async function getSimulatorContent(req, res) {
  assertObjectId(req.params.id);
  const screen = await Screen.findById(req.params.id)
    .select('name code integrationMode isDemo dimensions campus building location')
    .populate({ path: 'campus', select: 'name timezone' })
    .lean();
  if (!screen) throw ApiError.notFound('Screen not found');
  if (screen.integrationMode !== 'simulated') {
    throw ApiError.conflict('This screen uses hardware integration and cannot be rendered by the simulator');
  }

  const now = new Date();
  const candidates = await Announcement.find({
    status: ANNOUNCEMENT_STATUS.PUBLISHED,
    targetScreens: screen._id,
    // Only content inside its display window.
    $and: [
      { $or: [{ startAt: null }, { startAt: { $lte: now } }] },
      { $or: [{ endAt: null }, { endAt: { $gt: now } }] },
    ],
  })
    .select('title category priority contentType content displaySettings isEmergency publishedAt startAt endAt')
    .populate({ path: 'content.media', select: 'kind mimeType storedName' })
    .sort({ publishedAt: -1 })
    .limit(20)
    .lean();

  // Emergency first, then priority, then most recent.
  candidates.sort(
    (a, b) =>
      Number(b.isEmergency) - Number(a.isEmergency) ||
      (PRIORITY_WEIGHT[b.priority] || 0) - (PRIORITY_WEIGHT[a.priority] || 0) ||
      new Date(b.publishedAt) - new Date(a.publishedAt),
  );

  return ok(res, {
    mode: 'simulation',
    screen: {
      id: screen._id,
      name: screen.name,
      code: screen.code,
      isDemo: screen.isDemo,
      building: screen.building,
      location: screen.location,
      dimensions: screen.dimensions,
      timezone: screen.campus?.timezone || env.collegeTimezone,
    },
    // Rotation playlist; empty until announcements are published (Phase 3–5).
    playlist: candidates,
    serverTime: now.toISOString(),
  });
}
