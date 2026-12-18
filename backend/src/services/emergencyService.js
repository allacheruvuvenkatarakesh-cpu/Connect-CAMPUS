import crypto from 'node:crypto';
import mongoose from 'mongoose';
import { ANNOUNCEMENT_STATUS as AS, EMERGENCY_STATUS as ES, SEVERITY_RANK } from '../config/constants.js';
import { env } from '../config/env.js';
import { hasUserPermission, PERMISSIONS as P } from '../config/permissions.js';
import { queue, registerJobHandler, registerPlanner, runDue } from '../jobs/scheduleWorker.js';
import { Announcement, ApprovalLog, DisplayContent, EmergencyAlert, PublishingLog } from '../models/index.js';
import { emitToAllUsers, emitToMonitors, emitToUsers } from '../socket/index.js';
import { ApiError } from '../utils/ApiError.js';
import { escapeRegex } from '../utils/sanitize.js';
import { parseDateInput } from '../utils/datetime.js';
import { assertScreensAssignable } from './announcementService.js';
import { recordAudit } from './auditService.js';
import { adapterFor } from './controllerAdapter.js';
import { screenPublishDenial } from './displayPolicy.js';
import { refreshScreens } from './displayService.js';
import { deliveryDTO, loadScreensForPublish, publishContentToScreens, restoreScreens } from './ledService.js';
import { approverIds, notifyUsers, operatorIds } from './notificationService.js';
import { queueEmergencyBroadcast } from './pushService.js';

/**
 * EMERGENCY ALERT SERVICE (Phase 6)
 *
 *   create   (emergency:create)     → pending_approval; approvers are notified immediately
 *   approve  (emergency:authorize)  → approved; a backing emergency Announcement is created with
 *                                     the approval recorded (Phase 4 invariant), optional
 *                                     publishNow for one-step priority publishing
 *   publish  (emergency:publish)    → delivered to every target screen through the normal pipeline;
 *                                     tier-4 content overrides everything else on those screens
 *   cancel   (publish or authorize) → removed from the screens; what was showing before
 *                                     (schedules, normal content) comes back by itself
 *   expire   (job at endAt)         → same as cancel, automatically
 * Every step is audited, appended to the alert's history and sent live over Socket.IO.
 * Self-approval follows EMERGENCY_SELF_APPROVAL (never | critical | all; default critical).
 */

const POPULATE = [
  { path: 'targetScreens', select: 'name code slug integrationMode displayStatus dimensions' },
  { path: 'createdBy', select: 'name role' },
  { path: 'approvedBy', select: 'name role' },
  { path: 'rejectedBy', select: 'name role' },
  { path: 'publishedBy', select: 'name role' },
  { path: 'cancelledBy', select: 'name role' },
  { path: 'events.by', select: 'name role' },
];
const LIVE = [ES.SCHEDULED, ES.ACTIVE];
const idOf = (v) => String(v?._id ?? v);
const who = (u) => (u?.name ? { _id: String(u._id), name: u.name, role: u.role } : null);
const refOf = (id) => `emergency:${id}`;

function actionsFor(user, a) {
  const isCreator = idOf(a.createdBy) === String(user.id);
  const canAuthorize = hasUserPermission(user, P.EMERGENCY_AUTHORIZE);
  const canPublish = hasUserPermission(user, P.EMERGENCY_PUBLISH);
  const selfOk = env.emergencySelfApproval === 'all' || (env.emergencySelfApproval === 'critical' && a.severity === 'critical');
  return {
    canApprove: a.status === ES.PENDING && canAuthorize && (!isCreator || selfOk),
    canReject: a.status === ES.PENDING && canAuthorize,
    canPublish: a.status === ES.APPROVED && canPublish && new Date(a.endAt) > new Date(),
    canCancel: [ES.PENDING, ES.APPROVED, ...LIVE].includes(a.status) && (canPublish || canAuthorize || (isCreator && a.status === ES.PENDING)),
  };
}

export function alertDTO(a, user) {
  const plain = a.toObject ? a.toObject() : a;
  return {
    _id: String(plain._id),
    title: plain.title,
    message: plain.message,
    severity: plain.severity,
    targetScreens: (plain.targetScreens || []).map((s) => (s?.name ? { _id: String(s._id), name: s.name, code: s.code, slug: s.slug, integrationMode: s.integrationMode, displayStatus: s.displayStatus, dimensions: s.dimensions } : { _id: idOf(s) })),
    startAt: plain.startAt,
    endAt: plain.endAt,
    timezone: plain.timezone,
    status: plain.status,
    createdBy: who(plain.createdBy) || { _id: idOf(plain.createdBy) },
    approvedBy: who(plain.approvedBy),
    approvedAt: plain.approvedAt,
    approvalComment: plain.approvalComment,
    selfApproved: plain.selfApproved,
    rejectedBy: who(plain.rejectedBy),
    rejectedAt: plain.rejectedAt,
    rejectionReason: plain.rejectionReason,
    publishedBy: who(plain.publishedBy),
    publishedAt: plain.publishedAt,
    cancelledBy: who(plain.cancelledBy),
    cancelledAt: plain.cancelledAt,
    cancelReason: plain.cancelReason,
    expiredAt: plain.expiredAt,
    announcementId: plain.announcement ? idOf(plain.announcement) : null,
    events: (plain.events || []).map((e) => ({ at: e.at, action: e.action, detail: e.detail, by: who(e.by) })),
    createdAt: plain.createdAt,
    updatedAt: plain.updatedAt,
    actions: user ? actionsFor(user, plain) : undefined,
  };
}

const event = (action, by, detail = '') => ({ at: new Date(), action, by: by ?? null, detail: String(detail).slice(0, 500) });

function summary(a) {
  return { id: String(a._id), title: a.title, message: a.message, severity: a.severity, status: a.status, screens: (a.targetScreens || []).map(idOf), startAt: a.startAt, endAt: a.endAt };
}

async function load(id) {
  if (!mongoose.isValidObjectId(id)) throw ApiError.notFound('Emergency alert not found');
  const a = await EmergencyAlert.findById(id);
  if (!a) throw ApiError.notFound('Emergency alert not found');
  return a;
}

/** Atomic status change: only succeeds if the alert is still in one of `from`. */
async function transition(id, from, set, ev) {
  const updated = await EmergencyAlert.findOneAndUpdate({ _id: id, status: { $in: from } }, { $set: set, $push: { events: ev } }, { new: true, runValidators: false });
  return updated;
}

// ------------------------------------------------------------------ create

export async function createAlert(user, body, req) {
  const tz = env.collegeTimezone;
  const now = new Date();
  const startAt = body.startAt ? parseDateInput(body.startAt, tz) : now;
  const endAt = parseDateInput(body.endAt, tz);
  const problems = [];
  if (!startAt) problems.push({ field: 'startAt', message: 'Invalid start time' });
  if (!endAt) problems.push({ field: 'endAt', message: 'Invalid expiry time' });
  if (startAt && endAt) {
    if (endAt <= startAt) problems.push({ field: 'endAt', message: 'Expiry must be after the start time' });
    if (endAt <= now) problems.push({ field: 'endAt', message: 'Expiry must be in the future' });
    if (endAt - startAt > env.emergencyMaxHours * 3600_000) problems.push({ field: 'endAt', message: `An emergency alert can last at most ${env.emergencyMaxHours} hours` });
  }
  if (problems.length) throw new ApiError(400, 'VALIDATION_ERROR', problems[0].message, problems);
  const screenIds = [...new Set(body.targetScreens.map(String))];
  await assertScreensAssignable(user, screenIds);

  const a = await EmergencyAlert.create({
    title: body.title,
    message: body.message,
    severity: body.severity,
    targetScreens: screenIds,
    startAt: startAt < now ? now : startAt,
    endAt,
    timezone: tz,
    createdBy: user.id,
    events: [event('created', user.id, `${body.severity} alert for ${screenIds.length} screen(s)`)],
  });
  await recordAudit(req, { action: 'emergency.create', entityType: 'EmergencyAlert', entityId: a._id, message: `Created ${a.severity} emergency alert "${a.title}"`, metadata: { severity: a.severity, screens: screenIds.length } });

  const approvers = await approverIds({ exclude: user.id });
  await notifyUsers(approvers, {
    type: 'emergency_pending',
    title: `${a.severity.toUpperCase()} emergency alert needs authorisation`,
    message: `"${a.title}" by ${user.name}`,
    link: `/emergency/${a._id}`,
    entityType: 'EmergencyAlert',
    entityId: a._id,
  });
  const payload = summary(a);
  emitToUsers([...approvers, String(user.id)], 'emergency:created', payload);
  emitToMonitors('emergency:created', payload);

  if (body.approveAndPublish) {
    // One-step flow for an authorised approver (subject to the self-approval rule).
    return approveAlert(user, a._id, { comment: 'Created and authorised in one step', publishNow: true }, req);
  }
  return alertDTO(await EmergencyAlert.findById(a._id).populate(POPULATE), user);
}

// ------------------------------------------------------------------ approve / reject

function selfApprovalDenial(user, a) {
  if (idOf(a.createdBy) !== String(user.id)) return null;
  const mode = env.emergencySelfApproval;
  if (mode === 'all' || (mode === 'critical' && a.severity === 'critical')) return null;
  return new ApiError(
    403,
    'SELF_APPROVAL_NOT_ALLOWED',
    mode === 'critical' ? 'You can only authorise your own alert when it is CRITICAL. Another approver must authorise this one.' : 'Another approver must authorise this alert.',
  );
}

export async function approveAlert(user, id, { comment = '', publishNow = false } = {}, req) {
  const now = new Date();
  const a = await load(id);
  if (!hasUserPermission(user, P.EMERGENCY_AUTHORIZE)) {
    await recordAudit(req, { action: 'emergency.approve', entityType: 'EmergencyAlert', entityId: a._id, outcome: 'denied', message: 'Not authorised to approve emergency alerts' });
    throw new ApiError(403, 'FORBIDDEN', 'You are not authorised to approve emergency alerts');
  }
  if (a.status !== ES.PENDING) throw new ApiError(409, 'NOT_PENDING', `This alert is ${a.status.replace('_', ' ')}`);
  const selfDenial = selfApprovalDenial(user, a);
  if (selfDenial) {
    await recordAudit(req, { action: 'emergency.approve', entityType: 'EmergencyAlert', entityId: a._id, outcome: 'denied', message: selfDenial.message });
    throw selfDenial;
  }
  if (a.endAt <= now) throw new ApiError(409, 'EXPIRED', 'This alert has already reached its expiry time');
  const self = idOf(a.createdBy) === String(user.id);

  // Backing announcement: same pipeline, display engine and delivery tracking as everything else.
  const ann = await Announcement.create({
    title: a.title,
    description: `Emergency alert (${a.severity})`,
    category: 'emergency',
    priority: 'emergency',
    isEmergency: true,
    contentType: 'static_text',
    content: { text: a.message },
    template: 'emergency_alert',
    displaySettings: { animation: a.severity === 'critical' ? 'blink' : 'none', textAlign: 'center', durationSeconds: 30, transition: 'none' },
    targetScreens: a.targetScreens,
    startAt: a.startAt,
    endAt: a.endAt,
    timezone: a.timezone,
    status: AS.APPROVED,
    createdBy: a.createdBy,
    submittedAt: a.createdAt,
    approvedBy: user.id,
    approvedAt: now,
    approvalComment: comment,
    emergencyAuthorizedBy: user.id,
    emergencyAuthorizedAt: now,
  });
  const updated = await transition(
    a._id,
    [ES.PENDING],
    { status: ES.APPROVED, approvedBy: user.id, approvedAt: now, approvalComment: comment, selfApproved: self, announcement: ann._id },
    event(self ? 'self_approved' : 'approved', user.id, comment),
  );
  if (!updated) {
    await Announcement.deleteOne({ _id: ann._id }); // lost the race to another approver
    throw new ApiError(409, 'NOT_PENDING', 'This alert was already decided by someone else');
  }
  await ApprovalLog.create({ announcement: ann._id, announcementTitle: ann.title, submittedBy: a.createdBy, action: 'emergency_authorized', actor: user.id, actorRole: user.role, fromStatus: AS.PENDING, toStatus: AS.APPROVED, comment: comment.slice(0, 500) });
  await recordAudit(req, { action: self ? 'emergency.self_approve' : 'emergency.approve', entityType: 'EmergencyAlert', entityId: a._id, message: `Authorised ${a.severity} emergency alert "${a.title}"${self ? ' (self-approved)' : ''}` });

  await notifyUsers([idOf(a.createdBy), ...(await operatorIds())].filter((x) => x !== String(user.id)), {
    type: 'emergency_approved',
    title: 'Emergency alert authorised',
    message: `"${a.title}" is ready to publish`,
    link: `/emergency/${a._id}`,
    entityType: 'EmergencyAlert',
    entityId: a._id,
  });
  const payload = summary(updated);
  emitToMonitors('emergency:approved', payload);
  emitToUsers([idOf(a.createdBy), ...(await approverIds())], 'emergency:approved', payload);

  if (publishNow && hasUserPermission(user, P.EMERGENCY_PUBLISH)) return publishAlert(user, a._id, req);
  return alertDTO(await EmergencyAlert.findById(a._id).populate(POPULATE), user);
}

export async function rejectAlert(user, id, { reason }, req) {
  const a = await load(id);
  if (!hasUserPermission(user, P.EMERGENCY_AUTHORIZE)) throw new ApiError(403, 'FORBIDDEN', 'You are not authorised to reject emergency alerts');
  const updated = await transition(a._id, [ES.PENDING], { status: ES.REJECTED, rejectedBy: user.id, rejectedAt: new Date(), rejectionReason: reason }, event('rejected', user.id, reason));
  if (!updated) throw new ApiError(409, 'NOT_PENDING', `This alert is ${a.status.replace('_', ' ')}`);
  await recordAudit(req, { action: 'emergency.reject', entityType: 'EmergencyAlert', entityId: a._id, message: `Rejected emergency alert "${a.title}": ${reason}` });
  await notifyUsers([idOf(a.createdBy)], { type: 'emergency_rejected', title: 'Emergency alert rejected', message: `"${a.title}": ${reason}`, link: `/emergency/${a._id}`, entityType: 'EmergencyAlert', entityId: a._id });
  emitToMonitors('emergency:rejected', summary(updated));
  emitToUsers([idOf(a.createdBy)], 'emergency:rejected', summary(updated));
  return alertDTO(await EmergencyAlert.findById(a._id).populate(POPULATE), user);
}

// ------------------------------------------------------------------ publish

export async function publishAlert(user, id, req) {
  const now = new Date();
  const a = await load(id);
  if (!hasUserPermission(user, P.EMERGENCY_PUBLISH)) {
    await recordAudit(req, { action: 'emergency.publish', entityType: 'EmergencyAlert', entityId: a._id, outcome: 'denied', message: 'Not allowed to publish emergency alerts' });
    throw new ApiError(403, 'FORBIDDEN', 'You are not allowed to publish emergency alerts');
  }
  if (a.status !== ES.APPROVED || !a.approvedBy || !a.announcement) {
    await recordAudit(req, { action: 'emergency.publish', entityType: 'EmergencyAlert', entityId: a._id, outcome: 'denied', message: `Publish refused: alert is ${a.status}` });
    throw new ApiError(409, a.status === ES.PENDING ? 'NOT_APPROVED' : 'NOT_PUBLISHABLE', a.status === ES.PENDING ? 'This alert has not been authorised yet' : `This alert is ${a.status} and cannot be published`);
  }
  if (a.endAt <= now) throw new ApiError(409, 'EXPIRED', 'This alert has already reached its expiry time');

  // Claim the publish (prevents double publishing when two operators click at once).
  const status = a.startAt > now ? ES.SCHEDULED : ES.ACTIVE;
  const claimed = await transition(a._id, [ES.APPROVED], { status, publishedBy: user.id, publishedAt: now }, event('published', user.id, status === ES.SCHEDULED ? 'Starts later' : 'Live now'));
  if (!claimed) throw new ApiError(409, 'NOT_PUBLISHABLE', 'This alert was already published');

  const ann = await Announcement.findById(a.announcement);
  ann.status = status === ES.SCHEDULED ? AS.SCHEDULED : AS.PUBLISHED;
  ann.publishedAt = now;
  ann.publishedBy = user.id;
  await ann.save();

  const screens = await loadScreensForPublish(a.targetScreens);
  const usable = screens.filter((s) => !screenPublishDenial(s));
  const skipped = screens.filter((s) => screenPublishDenial(s)).map((s) => s.name);
  const { deliveries } = await publishContentToScreens({
    ann,
    screens: usable,
    publishedBy: user.id,
    initiatedBy: user.id,
    startAt: a.startAt,
    endAt: a.endAt,
    source: 'emergency',
    sourceKey: `emergency:${a._id}`,
    trigger: 'emergency',
    attemptId: `emerg-${a._id}-${crypto.randomUUID().slice(0, 8)}`,
    links: { emergencyAlert: a._id },
    snapshotExtra: { severity: a.severity },
  });
  await EmergencyAlert.updateOne({ _id: a._id }, { $inc: { publishCount: 1 }, $push: { events: event('delivery', null, deliveries.map((d) => `${d.screen.name}: ${d.stateLabel}`).join('; ') + (skipped.length ? `; skipped (maintenance/disabled): ${skipped.join(', ')}` : '')) } });

  // Jobs: activate (if it starts later) and expire at endAt. Persistent, so they survive restarts.
  if (status === ES.SCHEDULED) await queue.add('emergency.activate', { uniqueKey: `emerg:${a._id}:activate`, runAt: a.startAt, payload: { alertId: String(a._id) }, ref: refOf(a._id) });
  await queue.add('emergency.expire', { uniqueKey: `emerg:${a._id}:expire`, runAt: a.endAt, payload: { alertId: String(a._id) }, ref: refOf(a._id) });
  // Automatic retries for physical screens that did not get it (gateway offline …).
  for (const d of deliveries.filter((x) => !x.isSimulated && ['failed', 'unknown'].includes(x.state))) {
    const content = await DisplayContent.findOne({ lastPublishingLog: d._id }).select('_id').lean();
    if (content) await queue.add('delivery.retry', { uniqueKey: `retry:${content._id}`, runAt: new Date(now.getTime() + Math.min(env.deliveryRetryDelayMs, 30_000)), payload: { contentId: String(content._id) }, maxAttempts: env.deliveryRetryLimit, ref: refOf(a._id) });
  }

  const allFailed = deliveries.length > 0 && deliveries.every((d) => d.state === 'failed');
  await recordAudit(req, {
    action: 'emergency.publish',
    entityType: 'EmergencyAlert',
    entityId: a._id,
    outcome: allFailed ? 'failure' : 'success',
    message: `Published ${a.severity} emergency alert "${a.title}" to ${usable.length} screen(s)`,
    metadata: { deliveries: deliveries.map((d) => ({ screen: d.screen.code, state: d.state, simulated: d.isSimulated })), skipped },
  });
  if (allFailed || skipped.length) {
    await notifyUsers([String(user.id), idOf(a.createdBy), ...(await operatorIds())], {
      type: 'emergency_failed',
      title: allFailed ? 'Emergency alert NOT delivered' : 'Emergency alert skipped some screens',
      message: allFailed ? `"${a.title}" could not be delivered to any screen` : `"${a.title}" skipped: ${skipped.join(', ')}`,
      link: `/emergency/${a._id}`,
      entityType: 'EmergencyAlert',
      entityId: a._id,
    });
  }
  const fresh = await EmergencyAlert.findById(a._id);
  const payload = { ...summary(fresh), deliveries: deliveries.map((d) => ({ screen: d.screen.name, state: d.state, label: d.stateLabel })) };
  emitToAllUsers('emergency:published', payload);
  if (status === ES.ACTIVE) emitToAllUsers('emergency:alert', { id: String(ann._id), alertId: String(a._id), title: a.title, text: a.message, severity: a.severity });
  if (status === ES.ACTIVE) await queueEmergencyBroadcast(a._id); // Phase 10: every user, in-app + push
  if (env.schedulerEnabled) setImmediate(() => runDue(new Date()).catch(() => {}));
  return { ...alertDTO(await EmergencyAlert.findById(a._id).populate(POPULATE), user), deliveries };
}

// ------------------------------------------------------------------ end (cancel / expire)

/** Take an alert off its screens; what was showing before comes back (priority queue). */
async function takeDown(a, now, status) {
  const contents = await DisplayContent.find({ emergencyAlert: a._id, status: 'active' }).lean();
  if (contents.length) {
    await DisplayContent.updateMany({ _id: { $in: contents.map((c) => c._id) }, status: 'active' }, { $set: { status: status === ES.CANCELLED ? 'removed' : 'expired', endedAt: now, ...(status === ES.CANCELLED ? { removedAt: now } : {}) } });
    const screens = await loadScreensForPublish(contents.map((c) => c.screen));
    for (const screen of screens) {
      const c = contents.find((x) => idOf(x.screen) === String(screen._id));
      if (screen.integrationMode === 'hardware') await adapterFor(screen).clearContent({ contentId: String(c._id) }).catch(() => {});
    }
    await refreshScreens(contents.map((c) => c.screen)); // simulated pages restore from the new playlist
  }
  const restored = contents.length ? await restoreScreens(contents.map((c) => c.screen), now) : { restored: 0 };
  if (a.announcement) {
    await Announcement.updateOne({ _id: a.announcement, status: { $in: [AS.APPROVED, AS.SCHEDULED, AS.PUBLISHED] } }, { $set: { status: AS.EXPIRED, expiredAt: now } });
  }
  await queue.cancel({ ref: refOf(a._id) });
  return { screens: contents.map((c) => String(c.screen)), restored: restored.restored };
}

export async function cancelAlert(user, id, { reason }, req) {
  const now = new Date();
  const a = await load(id);
  const acts = actionsFor(user, a.toObject());
  if (!acts.canCancel) {
    await recordAudit(req, { action: 'emergency.cancel', entityType: 'EmergencyAlert', entityId: a._id, outcome: 'denied', message: `Cancel refused (status ${a.status})` });
    if (![ES.PENDING, ES.APPROVED, ...LIVE].includes(a.status)) throw new ApiError(409, 'NOT_CANCELLABLE', `This alert is already ${a.status}`);
    throw new ApiError(403, 'FORBIDDEN', 'You are not allowed to cancel this alert');
  }
  const updated = await transition(a._id, [ES.PENDING, ES.APPROVED, ...LIVE], { status: ES.CANCELLED, cancelledBy: user.id, cancelledAt: now, cancelReason: reason }, event('cancelled', user.id, reason));
  if (!updated) throw new ApiError(409, 'NOT_CANCELLABLE', 'This alert has already ended');
  const r = await takeDown(updated, now, ES.CANCELLED);
  await recordAudit(req, { action: 'emergency.cancel', entityType: 'EmergencyAlert', entityId: a._id, message: `Cancelled emergency alert "${a.title}": ${reason}`, metadata: r });
  if (LIVE.includes(a.status)) {
    await notifyUsers([idOf(a.createdBy), ...(await operatorIds())].filter((x) => x !== String(user.id)), { type: 'emergency_cancelled', title: 'Emergency alert cancelled', message: `"${a.title}": ${reason}`, link: `/emergency/${a._id}`, entityType: 'EmergencyAlert', entityId: a._id });
  }
  emitToAllUsers('emergency:cancelled', { ...summary(updated), reason, restoredScreens: r.screens });
  return alertDTO(await EmergencyAlert.findById(a._id).populate(POPULATE), user);
}

export async function expireAlert(alertId, now = new Date()) {
  const a = await EmergencyAlert.findById(alertId);
  if (!a) return { skipped: 'missing' };
  if (a.endAt > now) return { skipped: 'not_due' };
  const updated = await transition(a._id, [ES.APPROVED, ...LIVE], { status: ES.EXPIRED, expiredAt: now }, event('expired', null, 'Reached its expiry time'));
  if (!updated) return { skipped: a.status };
  const r = await takeDown(updated, now, ES.EXPIRED);
  await recordAudit(null, { action: 'emergency.expire', entityType: 'EmergencyAlert', entityId: a._id, actor: null, message: `Emergency alert "${a.title}" expired`, metadata: r });
  emitToAllUsers('emergency:expired', { ...summary(updated), restoredScreens: r.screens });
  return { expired: true, ...r };
}

export async function activateAlert(alertId, now = new Date()) {
  const updated = await transition(alertId, [ES.SCHEDULED], { status: ES.ACTIVE }, event('activated', null, 'Start time reached'));
  if (!updated) return { skipped: true };
  await Announcement.updateOne({ _id: updated.announcement, status: AS.SCHEDULED }, { $set: { status: AS.PUBLISHED } });
  const screens = (await DisplayContent.find({ emergencyAlert: updated._id, status: 'active' }).select('screen').lean()).map((c) => c.screen);
  await refreshScreens(screens);
  emitToAllUsers('emergency:alert', { id: idOf(updated.announcement), alertId: String(updated._id), title: updated.title, text: updated.message, severity: updated.severity });
  emitToMonitors('emergency:activated', summary(updated));
  await queueEmergencyBroadcast(updated._id); // Phase 10: every user, in-app + push
  return { activated: true, at: now };
}

/** Planner: alerts whose expiry passed while the server was down are expired now (recovery). */
export async function planEmergencies(now = new Date()) {
  const due = await EmergencyAlert.find({ status: { $in: [ES.APPROVED, ...LIVE] }, endAt: { $lte: now } }).select('_id');
  for (const { _id } of due) await expireAlert(_id, now);
  const starting = await EmergencyAlert.find({ status: ES.SCHEDULED, startAt: { $lte: now } }).select('_id');
  for (const { _id } of starting) await activateAlert(_id, now);
  return { expired: due.length, activated: starting.length };
}

// ------------------------------------------------------------------ reads

export async function listAlerts(user, { page = 1, limit = 20, status, severity, search, from, to }) {
  const filter = {};
  if (status?.length) filter.status = { $in: status };
  if (severity?.length) filter.severity = { $in: severity };
  if (search) filter.title = new RegExp(escapeRegex(search), 'i');
  if (from || to) {
    filter.createdAt = {};
    if (from) filter.createdAt.$gte = parseDateInput(`${from}T00:00`, env.collegeTimezone);
    if (to) filter.createdAt.$lte = parseDateInput(`${to}T23:59`, env.collegeTimezone);
  }
  const [items, total] = await Promise.all([
    EmergencyAlert.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).populate(POPULATE),
    EmergencyAlert.countDocuments(filter),
  ]);
  return { items: items.map((a) => alertDTO(a, user)), meta: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) } };
}

export async function getAlert(user, id) {
  const a = await EmergencyAlert.findById((await load(id))._id).populate(POPULATE);
  const logs = await PublishingLog.find({ emergencyAlert: a._id })
    .sort({ createdAt: -1 })
    .limit(100)
    .populate([{ path: 'announcement', select: 'title' }, { path: 'screen', select: 'name code slug' }, { path: 'initiatedBy', select: 'name role' }]);
  return { ...alertDTO(a, user), deliveries: logs.map(deliveryDTO) };
}

export async function emergencyDashboard(user) {
  const now = new Date();
  const [live, pending, approved, recent, counts] = await Promise.all([
    EmergencyAlert.find({ status: { $in: LIVE } }).sort({ startAt: 1 }).populate(POPULATE),
    EmergencyAlert.find({ status: ES.PENDING }).sort({ createdAt: 1 }).populate(POPULATE),
    EmergencyAlert.find({ status: ES.APPROVED }).sort({ approvedAt: -1 }).populate(POPULATE),
    EmergencyAlert.find({ status: { $in: [ES.EXPIRED, ES.CANCELLED, ES.REJECTED] } }).sort({ updatedAt: -1 }).limit(10).populate(POPULATE),
    EmergencyAlert.aggregate([{ $match: { createdAt: { $gte: new Date(now.getTime() - 30 * 86_400_000) } } }, { $group: { _id: '$severity', n: { $sum: 1 } } }]),
  ]);
  const sortBySeverity = (list) => list.sort((x, y) => (SEVERITY_RANK[y.severity] || 0) - (SEVERITY_RANK[x.severity] || 0));
  return {
    live: sortBySeverity(live).map((a) => alertDTO(a, user)),
    pending: sortBySeverity(pending).map((a) => alertDTO(a, user)),
    approved: approved.map((a) => alertDTO(a, user)),
    recent: recent.map((a) => alertDTO(a, user)),
    last30dBySeverity: Object.fromEntries(counts.map((c) => [c._id, c.n])),
    generatedAt: now,
  };
}

/** Users allowed to receive emergency approvals (for UI hints). */
export async function approverCount() {
  return (await approverIds()).length;
}

// ------------------------------------------------------------------ worker wiring

registerJobHandler('emergency.expire', ({ alertId }, { now }) => expireAlert(alertId, now));
registerJobHandler('emergency.activate', ({ alertId }, { now }) => activateAlert(alertId, now));
registerPlanner(planEmergencies);

