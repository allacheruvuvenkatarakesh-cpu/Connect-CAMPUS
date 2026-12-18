import crypto from 'node:crypto';
import { ANNOUNCEMENT_STATUS as S, DELIVERY_STATES as D } from '../config/constants.js';
import { Announcement, DisplayContent, Media, PublishingLog, Screen } from '../models/index.js';
import { emitToAllUsers, emitToMonitors, emitToUsers } from '../socket/index.js';
import { ApiError } from '../utils/ApiError.js';
import { escapeRegex } from '../utils/sanitize.js';
import { publishDenial } from './announcementPolicy.js';
import { loadDetailed, toDTO } from './announcementService.js';
import { recordAudit } from './auditService.js';
import { adapterFor } from './controllerAdapter.js';
import { canAdvanceDelivery, deliveryLabel, publishTargetsDenial, screenPublishDenial } from './displayPolicy.js';
import { refreshScreens, toDisplayItem } from './displayService.js';
import { onGatewayDelivery } from './gatewayService.js';
import { approverIds, notifyUsers } from './notificationService.js';
import { queueAnnouncementBroadcast } from './pushService.js';

/**
 * LED SERVICE — the publishing workflow.
 *   Staff creates → Principal approves → LED Operator selects screens → this service:
 *     1. checks the announcement is publishable (approved, not rejected/expired) and the screens
 *        are among those the Principal approved and are active
 *     2. freezes the approved content into a DisplayContent per screen
 *     3. creates a PublishingLog per screen (state "queued")
 *     4. hands each to the screen's controller adapter and records ONLY the states it has
 *        evidence for (gateway received → controller accepted → display confirmed / failed / unknown)
 * A simulated delivery is always flagged isSimulated and labelled "(simulated)".
 */

const SCREEN_FIELDS = 'name code slug integrationMode isDemo isActive displayStatus dimensions controller capabilities gateway';

export function deliveryDTO(log) {
  const ann = log.announcement;
  const scr = log.screen;
  return {
    _id: String(log._id),
    attemptId: log.attemptId,
    announcement: ann?.title !== undefined ? { _id: String(ann._id), title: ann.title } : { _id: String(ann), title: log.announcementTitle },
    screen: scr?.name ? { _id: String(scr._id), name: scr.name, code: scr.code, slug: scr.slug } : { _id: String(scr) },
    state: log.state,
    stateLabel: deliveryLabel(log.state, log.isSimulated),
    isSimulated: log.isSimulated,
    adapter: log.adapter,
    trigger: log.trigger,
    retryCount: log.retryCount,
    errorCode: log.errorCode || '',
    errorMessage: log.errorMessage || '',
    history: (log.stateHistory || []).map((h) => ({ state: h.state, label: deliveryLabel(h.state, log.isSimulated), at: h.at, detail: h.detail })),
    initiatedBy: log.initiatedBy?.name ? { name: log.initiatedBy.name, role: log.initiatedBy.role } : null,
    createdAt: log.createdAt,
    updatedAt: log.updatedAt,
  };
}

const LOG_POPULATE = [
  { path: 'announcement', select: 'title' },
  { path: 'screen', select: 'name code slug' },
  { path: 'initiatedBy', select: 'name role' },
];

/**
 * Apply one evidence step, forward-only and ATOMIC: the update only succeeds if the state is
 * still what we read (a concurrent gateway report cannot be overwritten by an older step).
 * Returns the populated log (possibly unchanged).
 */
export async function applyDeliveryState(logOrId, state, detail = '', code = '') {
  const id = logOrId?._id ?? logOrId;
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const fresh = await PublishingLog.findById(id).select('state screen initiatedBy').lean();
    if (!fresh || !canAdvanceDelivery(fresh.state, state)) break;
    const set = { state };
    if (state === D.FAILED) {
      set.errorCode = String(code || 'DELIVERY_FAILED').slice(0, 60);
      set.errorMessage = String(detail).slice(0, 1000);
    }
    const res = await PublishingLog.updateOne(
      { _id: id, state: fresh.state },
      { $set: set, $push: { stateHistory: { state, at: new Date(), detail: String(detail).slice(0, 500) } } },
    );
    if (!res.modifiedCount) continue; // someone else advanced it; re-read and re-check

    if (state === D.DISPLAY_CONFIRMED || state === D.ACCEPTED_BY_CONTROLLER) {
      await Screen.updateOne(
        { _id: fresh.screen },
        { $set: { lastContentUpdateAt: new Date(), ...(state === D.DISPLAY_CONFIRMED ? { lastSuccessfulDeliveryAt: new Date() } : {}) } },
      );
    }
    const populated = await PublishingLog.findById(id).populate(LOG_POPULATE);
    const dto = deliveryDTO(populated);
    // Phase 9: tell the operator who started it, once (a delivery can fail only once — forward-only states).
    if (state === D.FAILED && fresh.initiatedBy) {
      await notifyUsers([fresh.initiatedBy], {
        type: 'led_delivery_failed',
        title: `Delivery failed${populated.isSimulated ? ' (simulated)' : ''}: ${populated.announcementTitle}`.slice(0, 150),
        message: `${dto.screen.name || 'Screen'}: ${String(detail).slice(0, 200)}`,
        link: `/led?job=${id}`,
        entityType: 'PublishingLog',
        entityId: id,
      }).catch(() => {});
    }
    emitToMonitors('delivery:update', dto);
    if (fresh.initiatedBy) emitToUsers([fresh.initiatedBy], 'delivery:update', dto);
    emitToMonitors('screen:status', { screenId: dto.screen._id, lastDelivery: { state: dto.state, label: dto.stateLabel, at: new Date().toISOString() } });
    return populated;
  }
  return PublishingLog.findById(id).populate(LOG_POPULATE);
}

// Gateway reports ("gateway:delivery") flow through the same forward-only rule.
onGatewayDelivery((log, state, detail, code) => applyDeliveryState(log, state, detail, code));

async function deliver(log, screen, content) {
  const adapter = adapterFor(screen);
  let current = log;
  try {
    const steps = await adapter.publishContent(toDisplayItem(content), { logId: log._id, attemptId: log.attemptId });
    for (const step of steps) current = await applyDeliveryState(current, step.state, step.detail, step.code);
  } catch (err) {
    current = await applyDeliveryState(current, D.FAILED, `Delivery error: ${err.message}`.slice(0, 300), 'ADAPTER_ERROR');
  }
  return current;
}

// ------------------------------------------------------------------ publish

export async function loadScreensForPublish(screenIds) {
  return Screen.find({ _id: { $in: screenIds } }).select(SCREEN_FIELDS).populate({ path: 'gateway', select: 'name isSimulated isActive' });
}

async function buildSnapshot(ann, extra = {}) {
  return {
    title: ann.title,
    category: ann.category,
    priority: ann.priority,
    isEmergency: ann.isEmergency,
    contentType: ann.contentType,
    text: ann.content?.text || '',
    media: ann.content?.media
      ? { id: ann.content.media, ...(await Media.findById(ann.content.media).select('kind mimeType').lean().then((m) => ({ kind: m?.kind || null, mimeType: m?.mimeType || null }))) }
      : { id: null, kind: null, mimeType: null },
    template: ann.template || 'none',
    displaySettings: ann.displaySettings?.toObject ? ann.displaySettings.toObject() : { ...ann.displaySettings },
    ...extra,
  };
}

/**
 * The ONE publishing path used by manual publishing, schedules and emergency alerts (Phase 6).
 * For each screen: freeze the approved content in a DisplayContent (one active copy per
 * announcement × screen × source), create a PublishingLog and deliver it through the screen's
 * controller adapter. Deliveries run in parallel; states come only from acknowledgements.
 *
 * Idempotent: a PublishingLog is unique per (attemptId, screen). Schedules and emergencies use a
 * DETERMINISTIC attemptId, so running the same activation twice never publishes twice — the
 * existing delivery is returned instead.
 */
export async function publishContentToScreens({
  ann,
  screens,
  publishedBy,
  initiatedBy = null,
  startAt = ann.startAt,
  endAt = ann.endAt,
  source = 'manual',
  sourceKey = 'manual',
  trigger = 'manual',
  attemptId = crypto.randomUUID(),
  links = {}, // { schedule, scheduleRun, emergencyAlert, schedulePriority, conflictPolicy, occurrenceKey }
  snapshotExtra = {},
}) {
  const now = new Date();
  const snapshot = await buildSnapshot(ann, snapshotExtra);
  const jobs = [];
  const reused = [];
  for (const screen of screens) {
    const existing = await PublishingLog.findOne({ attemptId, screen: screen._id }).populate(LOG_POPULATE);
    if (existing) {
      reused.push(existing); // this exact attempt already ran for this screen
      continue;
    }
    await DisplayContent.updateMany(
      { announcement: ann._id, screen: screen._id, sourceKey, status: 'active' },
      { $set: { status: 'superseded', endedAt: now } },
    );
    const content = await DisplayContent.create({
      announcement: ann._id,
      screen: screen._id,
      snapshot,
      startAt,
      endAt,
      isSimulated: screen.integrationMode === 'simulated',
      publishedBy,
      publishedAt: now,
      lastAttemptId: attemptId,
      source,
      sourceKey,
      schedule: links.schedule ?? null,
      scheduleRun: links.scheduleRun ?? null,
      occurrenceKey: links.occurrenceKey ?? null,
      schedulePriority: links.schedulePriority ?? null,
      conflictPolicy: links.conflictPolicy ?? null,
      emergencyAlert: links.emergencyAlert ?? null,
    });
    let log;
    try {
      log = await PublishingLog.create({
        attemptId,
        announcement: ann._id,
        announcementTitle: ann.title,
        screen: screen._id,
        gateway: screen.gateway?._id ?? null,
        initiatedBy,
        trigger,
        isSimulated: screen.integrationMode === 'simulated',
        adapter: adapterFor(screen).name,
        displayContent: content._id,
        schedule: links.schedule ?? null,
        scheduleRun: links.scheduleRun ?? null,
        emergencyAlert: links.emergencyAlert ?? null,
      });
    } catch (err) {
      if (err?.code !== 11000) throw err;
      // A parallel run of the same attempt won the race: keep its delivery, drop our copy.
      await DisplayContent.updateOne({ _id: content._id }, { $set: { status: 'superseded', endedAt: now } });
      reused.push(await PublishingLog.findOne({ attemptId, screen: screen._id }).populate(LOG_POPULATE));
      continue;
    }
    content.lastPublishingLog = log._id;
    await content.save();
    jobs.push({ log, screen, content });
  }
  const results = await Promise.all(jobs.map(({ log, screen, content }) => deliver(log, screen, content)));
  return { attemptId, logs: [...results, ...reused], deliveries: [...results, ...reused].map(deliveryDTO), created: results.length };
}

export async function publishAnnouncement(user, { announcementId, screenIds, attemptId: requestedAttemptId }, req) {
  const ann = await Announcement.findById(announcementId);
  const denial = publishDenial(user, ann);
  if (denial) {
    await recordAudit(req, {
      action: 'announcement.publish',
      entityType: 'Announcement',
      entityId: ann?._id ?? null,
      outcome: 'denied',
      message: `Publish refused: ${denial.code}`,
    });
    throw denial;
  }
  const targetsDenial = publishTargetsDenial(ann, screenIds);
  if (targetsDenial) throw targetsDenial;

  const screens = await loadScreensForPublish(screenIds);
  if (screens.length !== new Set(screenIds.map(String)).size) throw ApiError.notFound('One or more screens were not found');
  for (const screen of screens) {
    const d = screenPublishDenial(screen);
    if (d) throw d;
  }

  const now = new Date();
  // Announcement becomes SCHEDULED (starts later) or PUBLISHED (live now).
  const wasPublished = ann.status === S.PUBLISHED;
  ann.status = ann.startAt && ann.startAt > now ? S.SCHEDULED : S.PUBLISHED;
  if (!ann.publishedAt) ann.publishedAt = now;
  ann.publishedBy = user.id;
  await ann.save();

  const { attemptId, deliveries } = await publishContentToScreens({
    ann,
    screens,
    publishedBy: user.id,
    initiatedBy: user.id,
    trigger: ann.isEmergency ? 'emergency' : 'manual',
    ...(requestedAttemptId ? { attemptId: requestedAttemptId } : {}), // Phase 9: client idempotency key
  });

  await recordAudit(req, {
    action: 'announcement.publish',
    entityType: 'Announcement',
    entityId: ann._id,
    message: `Published "${ann.title}" to ${screens.length} screen(s)`,
    metadata: { attemptId, screens: deliveries.map((d) => ({ screen: d.screen.code, state: d.state, simulated: d.isSimulated })) },
  });

  const simulatedOnly = deliveries.every((d) => d.isSimulated);
  if (!wasPublished && String(ann.createdBy) !== String(user.id)) {
    await notifyUsers([ann.createdBy], {
      type: 'announcement_published',
      title: ann.status === S.SCHEDULED ? 'Announcement scheduled' : 'Announcement published',
      message: `"${ann.title}" was ${ann.status} to ${screens.length} screen(s)${simulatedOnly ? ' (simulated displays)' : ''}`,
      link: `/announcements/${ann._id}`,
      entityType: 'Announcement',
      entityId: ann._id,
    });
  }
  const payload = { id: String(ann._id), title: ann.title, status: ann.status, screens: screens.map((s) => String(s._id)), simulated: simulatedOnly };
  emitToUsers([ann.createdBy, ...(await approverIds())], 'announcement:published', payload);
  emitToMonitors('announcement:published', payload);
  if (ann.isEmergency && ann.status === S.PUBLISHED) emitToAllUsers('emergency:alert', { ...payload, text: ann.content?.text || '' });
  // Phase 10: tell the matching audience (in-app + push). Once per announcement; emergency alerts
  // are announced by the emergency service when the ALERT goes live.
  if (!wasPublished && ann.status === S.PUBLISHED && !ann.isEmergency) await queueAnnouncementBroadcast(ann._id);

  return { announcement: toDTO(await loadDetailed(ann._id), user), attemptId, deliveries };
}

// ------------------------------------------------------------------ retry / remove

export async function retryDelivery(user, logId, req) {
  const old = await PublishingLog.findById(logId);
  if (!old) throw ApiError.notFound('Delivery not found');
  if (![D.FAILED, D.UNKNOWN].includes(old.state)) {
    throw new ApiError(409, 'NOT_RETRYABLE', `Only failed or unknown deliveries can be retried (this one is ${old.state})`);
  }
  const ann = await Announcement.findById(old.announcement);
  const denial = publishDenial(user, ann);
  if (denial) throw denial;
  const content = old.displayContent
    ? await DisplayContent.findOne({ _id: old.displayContent, status: 'active' })
    : await DisplayContent.findOne({ announcement: old.announcement, screen: old.screen, status: 'active' });
  if (!content) throw new ApiError(409, 'NOT_ON_SCREEN', 'This content is no longer active on the screen; publish it again instead');
  const screen = await Screen.findById(old.screen).select(SCREEN_FIELDS).populate({ path: 'gateway', select: 'name isSimulated isActive' });
  const d = screenPublishDenial(screen);
  if (d) throw d;

  const log = await PublishingLog.create({
    attemptId: crypto.randomUUID(),
    announcement: old.announcement,
    announcementTitle: old.announcementTitle,
    screen: old.screen,
    gateway: screen.gateway?._id ?? null,
    initiatedBy: user.id,
    trigger: 'retry',
    isSimulated: screen.integrationMode === 'simulated',
    adapter: adapterFor(screen).name,
    displayContent: content._id,
    retryCount: (old.retryCount || 0) + 1,
    schedule: content.schedule ?? null,
    scheduleRun: content.scheduleRun ?? null,
    emergencyAlert: content.emergencyAlert ?? null,
  });
  content.lastPublishingLog = log._id;
  content.lastAttemptId = log.attemptId;
  await content.save();
  const result = await deliver(log, screen, content);
  await recordAudit(req, { action: 'delivery.retry', entityType: 'PublishingLog', entityId: log._id, message: `Retried delivery of "${old.announcementTitle}" → ${result.state}` });
  return deliveryDTO(result);
}

export async function removeDisplayContent(user, contentId, req) {
  const content = await DisplayContent.findById(contentId);
  if (!content || content.status !== 'active') throw ApiError.notFound('Active display content not found');
  content.status = 'removed';
  content.removedBy = user.id;
  content.removedAt = new Date();
  content.endedAt = content.removedAt;
  await content.save();
  const screen = await Screen.findById(content.screen).select(SCREEN_FIELDS).populate({ path: 'gateway', select: 'name isSimulated isActive' });
  if (screen) await adapterFor(screen).clearContent({ contentId: String(content._id) });
  await refreshScreens([content.screen]);
  await recordAudit(req, { action: 'display.remove', entityType: 'DisplayContent', entityId: content._id, message: `Removed "${content.snapshot.title}" from ${screen?.name || 'screen'}` });
  emitToMonitors('screen:status', { screenId: String(content.screen), contentRemoved: String(content._id) });
  return { removed: true, id: String(content._id) };
}

// ------------------------------------------------------------------ history

export async function listDeliveries({ page, limit, screen, announcement, state, simulated, search }) {
  const filter = {};
  if (screen) filter.screen = screen;
  if (announcement) filter.announcement = announcement;
  if (state?.length) filter.state = { $in: state };
  if (simulated === 'true') filter.isSimulated = true;
  if (simulated === 'false') filter.isSimulated = false;
  if (search) filter.announcementTitle = new RegExp(escapeRegex(search), 'i');
  const [items, total] = await Promise.all([
    PublishingLog.find(filter)
      .sort({ createdAt: -1, _id: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .populate(LOG_POPULATE),
    PublishingLog.countDocuments(filter),
  ]);
  return { items: items.map(deliveryDTO), meta: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) } };
}

// ------------------------------------------------------------------ scheduler hooks

/**
 * Called every minute by the background job:
 *  - SCHEDULED announcements whose start time arrived become PUBLISHED
 *  - display content whose end time passed becomes EXPIRED
 *  - open display pages of affected screens are re-synced
 * (Display pages ALSO switch on their own clock, so they stay correct during network drops.)
 */
export async function runDisplaySchedule(now = new Date()) {
  const started = await Announcement.find({ status: S.SCHEDULED, startAt: { $lte: now } }).select('_id title createdBy isEmergency').lean();
  if (started.length) {
    await Announcement.updateMany({ _id: { $in: started.map((a) => a._id) }, status: S.SCHEDULED }, { $set: { status: S.PUBLISHED } });
  }
  // Schedule/emergency content is expired by its own job (which also restores physical screens);
  // this sweep is only a safety net for those, so it waits 2 minutes before touching them.
  const grace = new Date(now.getTime() - 120_000);
  const ended = await DisplayContent.find({
    status: 'active',
    endAt: { $ne: null, $lte: now },
    $or: [{ source: { $in: ['manual', null] } }, { endAt: { $lte: grace } }],
  })
    .select('_id screen')
    .lean();
  if (ended.length) {
    await DisplayContent.updateMany({ _id: { $in: ended.map((c) => c._id) }, status: 'active' }, { $set: { status: 'expired', endedAt: now } });
  }
  const startedScreens = started.length
    ? (await DisplayContent.find({ announcement: { $in: started.map((a) => a._id) }, status: 'active' }).select('screen').lean()).map((c) => c.screen)
    : [];
  const screens = [...startedScreens, ...ended.map((c) => c.screen)];
  if (screens.length) await refreshScreens(screens);
  for (const a of started) emitToMonitors('announcement:published', { id: String(a._id), title: a.title, status: S.PUBLISHED, scheduled: true });
  for (const a of started) if (!a.isEmergency) await queueAnnouncementBroadcast(a._id); // Phase 10
  return { activated: started.length, expiredContent: ended.length };
}


// ------------------------------------------------------------------ Phase 6: automatic re-delivery

/**
 * Deliver ACTIVE content again as a new attempt (system-initiated). Used when:
 *   - a gateway comes back online (gateway offline recovery)
 *   - a scheduled/emergency delivery failed (automatic retry job)
 *   - an emergency ends on a physical screen (restore the content that was showing before)
 * Only content that is still active and inside its window is re-delivered. Simulated screens are
 * re-synced by the display page itself, so they never need this.
 */
export async function redeliverContent(content, { trigger = 'retry', detail = '' } = {}) {
  const screen = await Screen.findById(content.screen).select(SCREEN_FIELDS).populate({ path: 'gateway', select: 'name isSimulated isActive' });
  if (!screen || screenPublishDenial(screen)) return null;
  const old = content.lastPublishingLog ? await PublishingLog.findById(content.lastPublishingLog).lean() : null;
  const log = await PublishingLog.create({
    attemptId: crypto.randomUUID(),
    announcement: content.announcement,
    announcementTitle: content.snapshot?.title || '',
    screen: screen._id,
    gateway: screen.gateway?._id ?? null,
    initiatedBy: null,
    trigger,
    isSimulated: screen.integrationMode === 'simulated',
    adapter: adapterFor(screen).name,
    displayContent: content._id,
    retryCount: (old?.retryCount || 0) + 1,
    schedule: content.schedule ?? null,
    scheduleRun: content.scheduleRun ?? null,
    emergencyAlert: content.emergencyAlert ?? null,
    stateHistory: [{ state: D.QUEUED, at: new Date(), detail: detail.slice(0, 500) }],
  });
  await DisplayContent.updateOne({ _id: content._id }, { $set: { lastPublishingLog: log._id, lastAttemptId: log.attemptId } });
  return deliver(log, screen, content);
}

/** Content currently showing (or about to) whose last delivery did not succeed. */
async function contentNeedingDelivery(filter, now) {
  const items = await DisplayContent.find({ ...filter, status: 'active', $or: [{ endAt: null }, { endAt: { $gt: now } }] }).lean();
  if (!items.length) return [];
  const logs = await PublishingLog.find({ _id: { $in: items.map((c) => c.lastPublishingLog).filter(Boolean) } }).select('state').lean();
  const stateOf = new Map(logs.map((l) => [String(l._id), l.state]));
  return items.filter((c) => [D.FAILED, D.UNKNOWN].includes(stateOf.get(String(c.lastPublishingLog))));
}

/** A gateway reconnected: re-deliver every active item on its screens that did not get through. */
export async function redeliverForGateway(gatewayId, now = new Date()) {
  const screenIds = (await Screen.find({ gateway: gatewayId, isActive: true, integrationMode: 'hardware' }).select('_id').lean()).map((s) => s._id);
  if (!screenIds.length) return { redelivered: 0, contentIds: [] };
  const items = await contentNeedingDelivery({ screen: { $in: screenIds } }, now);
  const results = [];
  for (const c of items) results.push(await redeliverContent(c, { trigger: 'retry', detail: 'Gateway reconnected: automatic re-delivery' }));
  return { redelivered: results.filter(Boolean).length, states: results.filter(Boolean).map((r) => r.state), contentIds: items.map((c) => c._id) };
}

/** Retry one item if its last delivery failed (automatic retry job). */
export async function retryContentIfNeeded(contentId, now = new Date()) {
  const [c] = await contentNeedingDelivery({ _id: contentId }, now);
  if (!c) return { retried: false };
  const r = await redeliverContent(c, { trigger: 'retry', detail: 'Automatic retry after a failed delivery' });
  return { retried: Boolean(r), state: r?.state ?? null };
}

/**
 * After an emergency ends on PHYSICAL screens, send the content that should be showing now
 * (scheduled/normal items) to the controller again, so it does not keep showing the alert.
 * Simulated display pages restore themselves from display:sync.
 */
export async function restoreScreens(screenIds, now = new Date()) {
  const hw = (await Screen.find({ _id: { $in: screenIds }, integrationMode: 'hardware', isActive: true }).select('_id').lean()).map((s) => s._id);
  let restored = 0;
  const liveWindow = { $and: [{ $or: [{ startAt: null }, { startAt: { $lte: now } }] }, { $or: [{ endAt: null }, { endAt: { $gt: now } }] }] };
  for (const screenId of hw) {
    // Never push normal content over an emergency that is still live on this screen.
    if (await DisplayContent.exists({ screen: screenId, status: 'active', 'snapshot.isEmergency': true, ...liveWindow })) continue;
    const items = await DisplayContent.find({ screen: screenId, status: 'active', 'snapshot.isEmergency': { $ne: true }, ...liveWindow }).lean();
    for (const c of items) {
      if (await redeliverContent(c, { trigger: 'restore', detail: 'Emergency ended: restoring the previous content' })) restored += 1;
    }
  }
  return { restored };
}
