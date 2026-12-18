/**
 * Phase 9 — LED JOBS. An "LED job" is one delivery of one approved announcement to one screen:
 * the existing PublishingLog (Phase 5), which already carries the six delivery states
 *   queued → gateway_received → accepted_by_controller → display_confirmed | failed | unknown
 * This service adds the operator-facing job API on top of the existing publishing workflow:
 *   - duplicate prevention (client request id = idempotency key; no second job while one is in flight)
 *   - retry limits (LED_MAX_RETRIES) on top of the existing retry rules
 *   - job detail with the full evidence history, and an operator summary
 * It never publishes unapproved announcements: publishAnnouncement() enforces the approval rules.
 */
import { DELIVERY_STATES as D } from '../config/constants.js';
import { env } from '../config/env.js';
import { Gateway, PublishingLog, Screen } from '../models/index.js';
import { ApiError } from '../utils/ApiError.js';
import { escapeRegex } from '../utils/sanitize.js';
import { hardwareReadiness } from './hardwarePolicy.js';
import { deliveryDTO, publishAnnouncement, retryDelivery } from './ledService.js';
import { toGatewayDTO } from './gatewayService.js';

export const IN_FLIGHT = [D.QUEUED, D.GATEWAY_RECEIVED];
export const PENDING = [D.QUEUED, D.GATEWAY_RECEIVED, D.ACCEPTED_BY_CONTROLLER];

const POPULATE = [
  { path: 'announcement', select: 'title status' },
  { path: 'screen', select: 'name code slug integrationMode' },
  { path: 'initiatedBy', select: 'name role' },
  { path: 'gateway', select: 'name isSimulated' },
];

/** Job DTO = delivery DTO + what an operator needs to act on it. */
export function jobDTO(log) {
  const base = deliveryDTO(log);
  const gw = log.gateway;
  return {
    ...base,
    gateway: gw?.name ? { _id: String(gw._id), name: gw.name, isSimulated: gw.isSimulated } : gw ? { _id: String(gw) } : null,
    screenMode: log.screen?.integrationMode || null,
    controllerResponse: log.controllerResponse ?? null,
    retryable: [D.FAILED, D.UNKNOWN].includes(log.state) && (log.retryCount || 0) < env.ledMaxRetries,
    retriesLeft: Math.max(0, env.ledMaxRetries - (log.retryCount || 0)),
    physicalDisplayConfirmed: log.state === D.DISPLAY_CONFIRMED && !log.isSimulated,
  };
}

/**
 * Create LED jobs for an approved announcement on selected screens.
 * @param body {{ announcementId, screenIds, requestId? }}  requestId = client idempotency key
 */
export async function createJobs(user, { announcementId, screenIds, requestId }, req) {
  const unique = [...new Set(screenIds.map(String))];
  // Same request sent twice (double click, network retry) → the same jobs, never new ones.
  const attemptId = requestId ? `req:${user.id}:${requestId}` : undefined;
  if (attemptId) {
    const previous = await PublishingLog.find({ attemptId }).populate(POPULATE);
    if (previous.length) {
      if (previous.some((p) => String(p.announcement?._id ?? p.announcement) !== String(announcementId))) {
        throw new ApiError(409, 'REQUEST_ID_REUSED', 'This request id was already used for another announcement');
      }
      return { duplicate: true, jobs: previous.map(jobDTO) };
    }
  }
  // No second job for a screen while one is still on its way.
  const since = new Date(Date.now() - env.ledDuplicateWindowMinutes * 60_000);
  const inFlight = await PublishingLog.find({ announcement: announcementId, screen: { $in: unique }, state: { $in: IN_FLIGHT }, createdAt: { $gte: since } })
    .populate({ path: 'screen', select: 'name' })
    .lean();
  if (inFlight.length) {
    throw new ApiError(
      409,
      'DUPLICATE_JOB',
      `A delivery of this announcement is already in progress on ${inFlight.map((l) => l.screen?.name || 'a screen').join(', ')}. Wait for its result or retry it once it fails.`,
      inFlight.map((l) => ({ field: 'screenIds', message: String(l.screen?._id ?? l.screen), jobId: String(l._id) })),
    );
  }
  const result = await publishAnnouncement(user, { announcementId, screenIds: unique, attemptId }, req);
  const logs = await PublishingLog.find({ attemptId: result.attemptId }).populate(POPULATE);
  return { duplicate: false, announcement: result.announcement, jobs: logs.map(jobDTO) };
}

export async function listJobs({ page = 1, limit = 25, state, pending, screen, gateway, simulated, search }) {
  const filter = {};
  if (pending) filter.state = { $in: PENDING };
  else if (state?.length) filter.state = { $in: state };
  if (screen) filter.screen = screen;
  if (gateway) filter.gateway = gateway;
  if (simulated === 'true') filter.isSimulated = true;
  if (simulated === 'false') filter.isSimulated = false;
  if (search) filter.announcementTitle = new RegExp(escapeRegex(search), 'i');
  const [items, total] = await Promise.all([
    PublishingLog.find(filter).sort({ createdAt: -1, _id: -1 }).skip((page - 1) * limit).limit(limit).populate(POPULATE),
    PublishingLog.countDocuments(filter),
  ]);
  return { items: items.map(jobDTO), meta: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) } };
}

export async function getJob(id) {
  const log = await PublishingLog.findById(id).populate(POPULATE);
  if (!log) throw ApiError.notFound('LED job not found');
  const attempts = await PublishingLog.find({ announcement: log.announcement?._id ?? log.announcement, screen: log.screen?._id ?? log.screen })
    .sort({ createdAt: -1 })
    .limit(20)
    .select('state isSimulated trigger retryCount createdAt errorCode')
    .lean();
  return { ...jobDTO(log), attempts: attempts.map((a) => ({ _id: String(a._id), state: a.state, isSimulated: a.isSimulated, trigger: a.trigger, retryCount: a.retryCount, errorCode: a.errorCode, createdAt: a.createdAt })) };
}

/** Retry a failed/unknown job, at most LED_MAX_RETRIES times, never while a newer attempt is in flight. */
export async function retryJob(user, id, req) {
  const log = await PublishingLog.findById(id).lean();
  if (!log) throw ApiError.notFound('LED job not found');
  if ((log.retryCount || 0) >= env.ledMaxRetries) {
    throw new ApiError(409, 'RETRY_LIMIT_REACHED', `This job was already retried ${log.retryCount} times (limit ${env.ledMaxRetries}). Check the gateway and controller, then publish again.`);
  }
  const newer = await PublishingLog.exists({ announcement: log.announcement, screen: log.screen, state: { $in: IN_FLIGHT }, createdAt: { $gt: log.createdAt } });
  if (newer) throw new ApiError(409, 'DUPLICATE_JOB', 'A newer delivery of this announcement to this screen is already in progress');
  const dto = await retryDelivery(user, id, req);
  return getJob(dto._id);
}

/** Operator dashboard data: job counts, gateways, screens with hardware readiness. */
export async function operatorSummary(now = new Date()) {
  const since = new Date(now.getTime() - 24 * 3600e3);
  const [byState, recentFailed, gateways, screens, pendingCount] = await Promise.all([
    PublishingLog.aggregate([{ $match: { createdAt: { $gte: since } } }, { $group: { _id: { state: '$state', simulated: '$isSimulated' }, count: { $sum: 1 } } }]),
    PublishingLog.find({ state: D.FAILED }).sort({ updatedAt: -1 }).limit(5).populate(POPULATE),
    Gateway.find({ isDeleted: { $ne: true } }).sort({ isSimulated: -1, name: 1 }).lean(),
    Screen.find({ isActive: true }).select('name code slug integrationMode isDemo displayStatus dimensions controller capabilities gateway hardwareProfile lastSuccessfulDeliveryAt lastContentUpdateAt').populate({ path: 'gateway', select: 'name isSimulated' }).sort({ name: 1 }).lean(),
    PublishingLog.countDocuments({ state: { $in: PENDING } }),
  ]);
  const counts = { real: {}, simulated: {} };
  for (const r of byState) counts[r._id.simulated ? 'simulated' : 'real'][r._id.state] = r.count;
  const gatewayDTOs = gateways.map(toGatewayDTO);
  const screenRows = screens.map((s) => {
    const hw = hardwareReadiness(s.hardwareProfile || {});
    return {
      _id: s._id,
      name: s.name,
      code: s.code,
      slug: s.slug,
      integrationMode: s.integrationMode,
      isDemo: s.isDemo,
      displayStatus: s.displayStatus,
      dimensions: s.dimensions,
      controller: s.controller,
      displayConfirmation: s.capabilities?.displayConfirmation === true,
      gateway: s.gateway ? { _id: s.gateway._id, name: s.gateway.name, isSimulated: s.gateway.isSimulated } : null,
      hardware: { readiness: hw.readiness, knownCount: hw.knownCount, total: hw.total, adapterAllowed: hw.adapterAllowed },
      lastContentUpdateAt: s.lastContentUpdateAt,
      lastSuccessfulDeliveryAt: s.lastSuccessfulDeliveryAt,
    };
  });
  // "Real hardware" only when a hardware screen's gateway is connected and runs a non-simulated adapter.
  const realHardwareActive = gatewayDTOs.some((g) => !g.isSimulated && g.connected && g.agent && !g.agent.simulatedOnly);
  return {
    simulatorMode: !realHardwareActive,
    realHardwareActive,
    pendingJobs: pendingCount,
    last24h: counts,
    recentFailed: recentFailed.map(jobDTO),
    gateways: gatewayDTOs,
    screens: screenRows,
    limits: { maxRetries: env.ledMaxRetries, duplicateWindowMinutes: env.ledDuplicateWindowMinutes },
  };
}
