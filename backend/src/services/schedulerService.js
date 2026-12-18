import mongoose from 'mongoose';
import { ANNOUNCEMENT_STATUS as S, DELIVERY_STATES as D } from '../config/constants.js';
import { env } from '../config/env.js';
import { hasUserPermission, PERMISSIONS as P } from '../config/permissions.js';
import { getWorkerId, queue, registerJobHandler, registerPlanner, runDue } from '../jobs/scheduleWorker.js';
import { Announcement, DisplayContent, EmergencyAlert, PublishingLog, Schedule, ScheduleRun, Screen, User } from '../models/index.js';
import { emitToMonitors, emitToUsers } from '../socket/index.js';
import { ApiError } from '../utils/ApiError.js';
import { escapeRegex } from '../utils/sanitize.js';
import { publishDenial } from './announcementPolicy.js';
import { recordAudit } from './auditService.js';
import { adapterFor } from './controllerAdapter.js';
import { publishTargetsDenial, screenPublishDenial } from './displayPolicy.js';
import { refreshScreens } from './displayService.js';
import { onGatewayConnected } from './gatewayService.js';
import {
  loadScreensForPublish,
  publishContentToScreens,
  redeliverForGateway,
  restoreScreens,
  retryContentIfNeeded,
} from './ledService.js';
import { notifyUsers, operatorIds } from './notificationService.js';
import { describeRecurrence, nextOccurrence, occurrencesBetween, outsideApprovedWindow, scheduleProblems, wallToUtc } from './schedulePolicy.js';

/**
 * SCHEDULER SERVICE — automatic scheduling of APPROVED announcements (Phase 6).
 *
 *   create/edit  → validate (approved announcement, approved screens, inside the approved window,
 *                  no conflicting schedule) → plan: queue an "activate" job at the next occurrence's
 *                  start and an "expire" job at its end (persistent jobs, see jobs/)
 *   activate     → claim the occurrence run atomically → publish to the screens through the
 *                  normal publishing pipeline (deterministic attemptId = idempotent)
 *   expire       → expire that occurrence's display content → plan the next occurrence
 *   planner      → every minute (and at start-up) re-plans every live schedule; occurrences whose
 *                  whole window passed while the server was down are recorded as "missed",
 *                  an occurrence that is still running is activated late
 * Delivery states are never invented: a run only says what the screens acknowledged.
 */

const POPULATE = [
  { path: 'announcement', select: 'title status isEmergency priority contentType createdBy startAt endAt targetScreens' },
  { path: 'screens', select: 'name code slug integrationMode displayStatus' },
  { path: 'createdBy', select: 'name role' },
  { path: 'cancelledBy', select: 'name role' },
  { path: 'changes.by', select: 'name role' },
];
const LIVE = ['scheduled', 'active'];
const idOf = (v) => String(v?._id ?? v);
const refOf = (id) => `schedule:${id}`;

export function scheduleDTO(s, user) {
  const plain = s.toObject ? s.toObject() : s;
  const canManage = user ? hasUserPermission(user, P.SCHEDULES_MANAGE) : false;
  return {
    _id: String(plain._id),
    announcement: plain.announcement?.title !== undefined
      ? { _id: String(plain.announcement._id), title: plain.announcement.title, status: plain.announcement.status, isEmergency: plain.announcement.isEmergency, priority: plain.announcement.priority, contentType: plain.announcement.contentType, endAt: plain.announcement.endAt }
      : { _id: idOf(plain.announcement) },
    screens: (plain.screens || []).map((x) => (x?.name ? { _id: String(x._id), name: x.name, code: x.code, slug: x.slug, integrationMode: x.integrationMode, displayStatus: x.displayStatus } : { _id: idOf(x) })),
    timezone: plain.timezone,
    startDate: plain.startDate,
    endDate: plain.endDate,
    startTime: plain.startTime,
    endTime: plain.endTime,
    recurrence: {
      type: plain.recurrence?.type || 'none',
      daysOfWeek: plain.recurrence?.daysOfWeek || [],
      interval: plain.recurrence?.interval || 1,
      unit: plain.recurrence?.unit || 'day',
      exceptDates: plain.recurrence?.exceptDates || [],
    },
    recurrenceLabel: describeRecurrence(plain),
    priority: plain.priority,
    conflictPolicy: plain.conflictPolicy,
    notes: plain.notes || '',
    status: plain.status,
    revision: plain.revision,
    nextOccurrence: plain.nextOccurrence?.start ? plain.nextOccurrence : null,
    lastRunStatus: plain.lastRunStatus,
    lastError: plain.lastError || '',
    failureCount: plain.failureCount || 0,
    lastActivatedAt: plain.lastActivatedAt,
    lastExpiredAt: plain.lastExpiredAt,
    createdBy: plain.createdBy?.name ? { _id: String(plain.createdBy._id), name: plain.createdBy.name, role: plain.createdBy.role } : { _id: idOf(plain.createdBy) },
    cancelledBy: plain.cancelledBy?.name ? { name: plain.cancelledBy.name } : null,
    cancelledAt: plain.cancelledAt,
    cancelReason: plain.cancelReason || '',
    changes: (plain.changes || []).map((c) => ({ at: c.at, action: c.action, detail: c.detail, by: c.by?.name ? { name: c.by.name, role: c.by.role } : null })),
    createdAt: plain.createdAt,
    updatedAt: plain.updatedAt,
    actions: { canEdit: canManage && LIVE.includes(plain.status), canCancel: canManage && LIVE.includes(plain.status) },
  };
}

export function runDTO(r) {
  return {
    _id: String(r._id),
    schedule: idOf(r.schedule),
    announcementTitle: r.announcementTitle,
    occurrenceKey: r.occurrenceKey,
    revision: r.revision,
    start: r.start,
    end: r.end,
    status: r.status,
    activatedAt: r.activatedAt,
    activatedLate: r.activatedLate,
    expiredAt: r.expiredAt,
    failedAt: r.failedAt,
    error: r.error,
    errorCode: r.errorCode,
    screens: (r.screens || []).map((x) => ({ screen: idOf(x.screen), screenName: x.screenName, deliveryState: x.deliveryState, skipped: x.skipped, publishingLog: x.publishingLog ? String(x.publishingLog) : null })),
  };
}

function emitSchedule(event, s, payload = {}) {
  const body = { scheduleId: String(s._id), title: s.announcement?.title || payload.title || '', ...payload, at: new Date().toISOString() };
  emitToMonitors(event, body);
  emitToUsers([idOf(s.createdBy)], event, body);
}

/** Ask the worker to look at the queue now (instead of waiting for its next poll). */
function nudgeWorker() {
  if (!env.schedulerEnabled) return;
  setImmediate(() => runDue(new Date()).catch((err) => console.error('[scheduler] nudge failed:', err.message)));
}

// ------------------------------------------------------------------ planning

/**
 * Make sure the schedule's current/next occurrence has its run record and its two jobs.
 * Safe to call any number of times (unique keys), which is what makes restart recovery work.
 */
export async function planSchedule(scheduleOrId, now = new Date()) {
  const s = scheduleOrId?._id && scheduleOrId.save ? scheduleOrId : await Schedule.findById(scheduleOrId);
  if (!s || !LIVE.includes(s.status)) return { planned: false };
  const plain = s.toObject();

  // 1. Occurrences that ended while nobody was watching (server down): record them as missed.
  const ann = await Announcement.findById(s.announcement).select('title').lean();
  const since = s.lastPlannedAt || s.createdAt || now;
  const passed = occurrencesBetween(plain, new Date(since.getTime() - 1), now, { limit: 50 }).filter((o) => o.end <= now);
  for (const o of passed) {
    await ScheduleRun.updateOne(
      { schedule: s._id, occurrenceKey: o.key, revision: s.revision },
      { $setOnInsert: { announcement: s.announcement, announcementTitle: ann?.title || '', start: o.start, end: o.end, status: 'missed', error: 'The whole window passed while the scheduler was not running' } },
      { upsert: true },
    );
    await ScheduleRun.updateOne({ schedule: s._id, occurrenceKey: o.key, revision: s.revision, status: 'pending' }, { $set: { status: 'missed', error: 'The whole window passed before it could be activated' } });
  }

  // 2. The current or next occurrence.
  const occ = nextOccurrence(plain, now);
  if (!occ) {
    const activeRun = await ScheduleRun.exists({ schedule: s._id, status: { $in: ['active', 'activating'] } });
    if (!activeRun) {
      s.status = 'completed';
      s.isActive = false;
      s.nextOccurrence = { key: null, start: null, end: null };
      s.lastPlannedAt = now;
      s.changes.push({ at: now, by: null, action: 'completed', detail: 'No more occurrences' });
      await s.save();
      await queue.cancel({ ref: refOf(s._id) });
    }
    return { planned: false, completed: !activeRun };
  }

  await ScheduleRun.updateOne(
    { schedule: s._id, occurrenceKey: occ.key, revision: s.revision },
    { $setOnInsert: { announcement: s.announcement, announcementTitle: ann?.title || '', start: occ.start, end: occ.end, status: 'pending' } },
    { upsert: true },
  );

  const base = `sched:${s._id}:r${s.revision}:${occ.key}`;
  const payload = { scheduleId: String(s._id), revision: s.revision, occurrenceKey: occ.key };
  await queue.add('schedule.activate', { uniqueKey: `${base}:activate`, runAt: occ.start < now ? now : occ.start, payload, ref: refOf(s._id) });
  await queue.add('schedule.expire', { uniqueKey: `${base}:expire`, runAt: occ.end, payload, ref: refOf(s._id) });

  const run = await ScheduleRun.findOne({ schedule: s._id, occurrenceKey: occ.key, revision: s.revision }).select('status').lean();
  await Schedule.updateOne(
    { _id: s._id, status: { $in: LIVE } },
    { $set: { nextOccurrence: { key: occ.key, start: occ.start, end: occ.end }, lastPlannedAt: now, status: run?.status === 'active' ? 'active' : 'scheduled' } },
  );
  return { planned: true, occurrence: occ };
}

export async function planAllSchedules(now = new Date()) {
  const live = await Schedule.find({ status: { $in: LIVE } }).select('_id');
  let planned = 0;
  for (const { _id } of live) {
    try {
      if ((await planSchedule(_id, now)).planned) planned += 1;
    } catch (err) {
      console.error(`[scheduler] planning schedule ${_id} failed:`, err.message);
    }
  }
  return { schedules: live.length, planned };
}

// ------------------------------------------------------------------ activation / expiry (job handlers)

async function failRun(run, s, { code, message }, now) {
  run.status = 'failed';
  run.failedAt = now;
  run.errorCode = code;
  run.error = message;
  await run.save();
  await Schedule.updateOne({ _id: s._id }, { $set: { lastRunStatus: 'failed', lastError: message }, $inc: { failureCount: 1 } });
  await recordAudit(null, { action: 'schedule.run_failed', entityType: 'Schedule', entityId: s._id, outcome: 'failure', actor: null, message: `Occurrence ${run.occurrenceKey} failed: ${message}`, metadata: { code, runId: String(run._id) } });
  const recipients = [idOf(s.createdBy), ...(await operatorIds())];
  await notifyUsers(recipients, {
    type: 'schedule_failed',
    title: 'Scheduled announcement failed',
    message: `"${run.announcementTitle}" (${run.occurrenceKey}): ${message}`,
    link: `/schedules/${s._id}`,
    entityType: 'Schedule',
    entityId: s._id,
  });
  emitSchedule('schedule:failed', s, { runId: String(run._id), occurrenceKey: run.occurrenceKey, code, message, title: run.announcementTitle });
  return { failed: true, code };
}

export async function activateOccurrence({ scheduleId, revision, occurrenceKey }, now = new Date()) {
  const s = await Schedule.findById(scheduleId);
  if (!s || !LIVE.includes(s.status) || s.revision !== revision) return { skipped: 'stale' };

  // Claim the occurrence: only ONE activation can move it out of "pending".
  const run = await ScheduleRun.findOneAndUpdate(
    { schedule: s._id, occurrenceKey, revision, status: 'pending' },
    { $set: { status: 'activating' } },
    { new: true },
  );
  if (!run) {
    const existing = await ScheduleRun.findOne({ schedule: s._id, occurrenceKey, revision }).select('status').lean();
    return { skipped: 'duplicate', status: existing?.status ?? null };
  }
  if (run.end <= now) {
    run.status = 'missed';
    run.error = 'The window was already over when the activation ran';
    await run.save();
    return { skipped: 'missed' };
  }

  try {
    const ann = await Announcement.findById(s.announcement);
    run.announcementTitle = ann?.title || run.announcementTitle;
    const owner = await User.findById(s.createdBy).select('role isActive canApproveAnnouncements').lean();
    // The scheduler acts with the authority of the person who created the schedule: if that
    // account was disabled or lost publishing rights, the occurrence is refused.
    if (!owner?.isActive || !hasUserPermission(owner, P.SCHEDULES_MANAGE)) {
      return await failRun(run, s, { code: 'SCHEDULER_UNAUTHORIZED', message: 'The schedule owner is disabled or no longer allowed to publish' }, now);
    }
    const denial = publishDenial({ ...owner, id: owner._id }, ann, now) || publishTargetsDenial(ann, s.screens.map(String));
    if (denial) return await failRun(run, s, { code: denial.code, message: denial.message }, now);

    const screens = await loadScreensForPublish(s.screens);
    const usable = [];
    run.screens = [];
    for (const screen of screens) {
      const d = screenPublishDenial(screen);
      if (d) run.screens.push({ screen: screen._id, screenName: screen.name, skipped: d.message });
      else usable.push(screen);
    }
    if (!usable.length) {
      await run.save();
      return await failRun(run, s, { code: 'NO_USABLE_SCREEN', message: 'Every screen of this schedule is in maintenance, disabled or missing' }, now);
    }

    if ([S.APPROVED, S.SCHEDULED].includes(ann.status)) {
      ann.status = S.PUBLISHED;
      if (!ann.publishedAt) ann.publishedAt = now;
      if (!ann.publishedBy) ann.publishedBy = s.createdBy;
      await ann.save();
    }

    const endAt = ann.endAt && ann.endAt < run.end ? ann.endAt : run.end;
    const { deliveries } = await publishContentToScreens({
      ann,
      screens: usable,
      publishedBy: s.createdBy,
      initiatedBy: null, // the scheduler
      startAt: run.start,
      endAt,
      source: 'schedule',
      sourceKey: `schedule:${s._id}`,
      trigger: 'schedule',
      attemptId: `sched-${s._id}-r${revision}-${occurrenceKey}`,
      links: { schedule: s._id, scheduleRun: run._id, occurrenceKey, schedulePriority: s.priority, conflictPolicy: s.conflictPolicy },
    });
    for (const d of deliveries) {
      run.screens.push({ screen: d.screen._id, screenName: d.screen.name || '', deliveryState: d.state, publishingLog: d._id });
    }
    run.attemptId = `sched-${s._id}-r${revision}-${occurrenceKey}`;

    // Automatic retries for screens whose delivery failed (e.g. gateway offline).
    const failed = deliveries.filter((d) => d.state === D.FAILED || d.state === D.UNKNOWN);
    for (const d of failed) {
      const content = await DisplayContent.findOne({ lastPublishingLog: d._id }).select('_id').lean();
      if (content && !d.isSimulated) {
        await queue.add('delivery.retry', { uniqueKey: `retry:${content._id}`, runAt: new Date(now.getTime() + env.deliveryRetryDelayMs), payload: { contentId: String(content._id) }, maxAttempts: env.deliveryRetryLimit, ref: refOf(s._id) });
      }
    }

    if (deliveries.length && deliveries.every((d) => d.state === D.FAILED)) {
      await run.save();
      return await failRun(run, s, { code: 'DELIVERY_FAILED', message: `No screen accepted the content (${deliveries.map((d) => `${d.screen.name || d.screen._id}: ${d.errorCode || d.state}`).join('; ')})` }, now);
    }

    run.status = 'active';
    run.activatedAt = now;
    run.activatedLate = now.getTime() - run.start.getTime() > 60_000;
    await run.save();
    await Schedule.updateOne({ _id: s._id }, { $set: { status: 'active', currentRun: run._id, lastActivatedAt: now, lastRunStatus: 'active', lastError: '' } });
    emitSchedule('schedule:activated', s, {
      runId: String(run._id),
      occurrenceKey,
      title: run.announcementTitle,
      late: run.activatedLate,
      deliveries: deliveries.map((d) => ({ screen: d.screen.name, state: d.state, label: d.stateLabel })),
    });
    return { activated: true, deliveries: deliveries.map((d) => d.state) };
  } catch (err) {
    // Release the claim so the retried job can try again.
    await ScheduleRun.updateOne({ _id: run._id, status: 'activating' }, { $set: { status: 'pending', error: String(err.message).slice(0, 1000) } });
    throw err;
  }
}

export async function expireOccurrence({ scheduleId, revision, occurrenceKey }, now = new Date()) {
  const s = await Schedule.findById(scheduleId);
  if (!s) return { skipped: 'missing' };
  if (s.revision !== revision) return { skipped: 'stale' };
  const contents = await DisplayContent.find({ schedule: s._id, occurrenceKey, status: 'active' }).lean();
  if (contents.length) {
    await DisplayContent.updateMany({ _id: { $in: contents.map((c) => c._id) }, status: 'active' }, { $set: { status: 'expired', endedAt: now } });
    const screens = await loadScreensForPublish(contents.map((c) => c.screen));
    for (const screen of screens) {
      const c = contents.find((x) => idOf(x.screen) === String(screen._id));
      if (screen.integrationMode === 'hardware') await adapterFor(screen).clearContent({ contentId: String(c._id) }).catch(() => {});
    }
    await refreshScreens(contents.map((c) => c.screen));
    await restoreScreens(contents.map((c) => c.screen), now);
  }
  const run = await ScheduleRun.findOne({ schedule: s._id, occurrenceKey, revision });
  if (run && ['active', 'activating', 'failed', 'pending'].includes(run.status)) {
    if (run.status === 'pending') {
      run.status = 'missed';
      run.error = run.error || 'Not activated before the window ended';
    } else if (run.status !== 'failed') {
      run.status = 'expired';
    }
    run.expiredAt = now;
    await run.save();
  }
  await Schedule.updateOne({ _id: s._id }, { $set: { lastExpiredAt: now, currentRun: null, ...(s.status === 'active' ? { status: 'scheduled' } : {}) } });
  emitSchedule('schedule:expired', s, { occurrenceKey, runId: run ? String(run._id) : null, title: run?.announcementTitle || '' });
  const next = await planSchedule(s._id, now);
  return { expired: contents.length, next: next.occurrence?.key ?? null, completed: Boolean(next.completed) };
}

// ------------------------------------------------------------------ CRUD

function toModelFields(body, tz) {
  const out = {};
  for (const k of ['startDate', 'endDate', 'startTime', 'endTime', 'priority', 'conflictPolicy', 'notes']) if (body[k] !== undefined) out[k] = body[k];
  if (body.timezone !== undefined) out.timezone = body.timezone || tz;
  if (body.recurrence !== undefined) {
    out.recurrence = {
      type: body.recurrence.type || 'none',
      daysOfWeek: [...new Set(body.recurrence.daysOfWeek || [])].sort(),
      interval: body.recurrence.interval || 1,
      unit: body.recurrence.unit || 'day',
      exceptDates: [...new Set(body.recurrence.exceptDates || [])].sort(),
    };
  }
  if (body.screenIds !== undefined) out.screens = [...new Set(body.screenIds.map(String))];
  return out;
}

function validationError(problems) {
  return new ApiError(400, 'VALIDATION_ERROR', problems[0].message, problems.map((p) => ({ field: p.field, message: p.message })));
}

async function validateCandidate(user, candidate, ann, now) {
  const problems = scheduleProblems(candidate);
  if (problems.length) throw validationError(problems);
  const denial = publishDenial(user, ann, now);
  if (denial) throw denial;
  const targets = publishTargetsDenial(ann, candidate.screens.map(String));
  if (targets) throw targets;
  const screens = await Screen.find({ _id: { $in: candidate.screens }, isActive: true }).select('_id displayStatus name').lean();
  if (screens.length !== candidate.screens.length) throw ApiError.notFound('One or more screens were not found');
  if (!nextOccurrence(candidate, now)) {
    throw new ApiError(400, 'SCHEDULE_IN_PAST', 'Every occurrence of this schedule is already in the past', [{ field: 'endDate', message: 'Choose dates in the future' }]);
  }
  const outside = outsideApprovedWindow(candidate, ann);
  if (outside) throw new ApiError(400, 'OUTSIDE_APPROVED_WINDOW', outside.message, [outside]);
  const conflicts = await Schedule.findConflicts(candidate);
  if (conflicts.length) {
    const c = conflicts[0];
    const names = c.schedule.screens.filter((x) => c.screens.includes(String(x._id))).map((x) => x.name);
    throw new ApiError(
      409,
      'SCHEDULE_CONFLICT',
      `Conflicts with the schedule for "${c.schedule.announcement?.title}" on ${names.join(', ')} from ${c.overlap.start.toISOString()}. Change the time, or give both schedules the priority rule with different priorities.`,
      conflicts.map((x) => ({ field: 'schedule', message: `${x.schedule.announcement?.title || 'schedule'} (${String(x.schedule._id)})`, scheduleId: String(x.schedule._id), overlapStart: x.overlap.start, overlapEnd: x.overlap.end, screens: x.screens })),
    );
  }
}

export async function createSchedule(user, body, req) {
  const now = new Date();
  const ann = await Announcement.findById(body.announcementId);
  if (!ann) throw ApiError.notFound('Announcement not found');
  const fields = toModelFields(body, env.collegeTimezone);
  const s = new Schedule({ announcement: ann._id, timezone: env.collegeTimezone, createdBy: user.id, ...fields });
  const candidate = { ...s.toObject(), _id: s._id };
  await validateCandidate(user, candidate, ann, now);
  s.changes.push({ at: now, by: user.id, action: 'created', detail: describeRecurrence(candidate) });
  await s.save();
  if (ann.status === S.APPROVED) {
    ann.status = S.SCHEDULED;
    await ann.save();
  }
  await planSchedule(s, now);
  await recordAudit(req, { action: 'schedule.create', entityType: 'Schedule', entityId: s._id, message: `Scheduled "${ann.title}" (${describeRecurrence(candidate)}) on ${s.screens.length} screen(s)` });
  const full = await Schedule.findById(s._id).populate(POPULATE);
  emitSchedule('schedule:created', full, { title: ann.title });
  nudgeWorker();
  return scheduleDTO(full, user);
}

/** Stop everything a schedule is currently doing (used by edit and cancel). Keeps history. */
async function stopCurrent(s, reason, now) {
  await queue.cancel({ ref: refOf(s._id) });
  await ScheduleRun.updateMany({ schedule: s._id, status: 'pending' }, { $set: { status: 'cancelled', error: reason } });
  await ScheduleRun.updateMany({ schedule: s._id, status: { $in: ['active', 'activating'] } }, { $set: { status: 'cancelled', error: reason, expiredAt: now } });
  const contents = await DisplayContent.find({ schedule: s._id, status: 'active' }).lean();
  if (contents.length) {
    await DisplayContent.updateMany({ _id: { $in: contents.map((c) => c._id) }, status: 'active' }, { $set: { status: 'removed', removedAt: now, endedAt: now } });
    const screens = await loadScreensForPublish(contents.map((c) => c.screen));
    for (const screen of screens) {
      const c = contents.find((x) => idOf(x.screen) === String(screen._id));
      if (screen.integrationMode === 'hardware') await adapterFor(screen).clearContent({ contentId: String(c._id) }).catch(() => {});
    }
    await refreshScreens(contents.map((c) => c.screen));
    await restoreScreens(contents.map((c) => c.screen), now);
  }
  return contents.length;
}

export async function updateSchedule(user, id, body, req) {
  const now = new Date();
  const s = await Schedule.findById(id);
  if (!s) throw ApiError.notFound('Schedule not found');
  if (!LIVE.includes(s.status)) throw new ApiError(409, 'NOT_EDITABLE', `This schedule is ${s.status} and can no longer be changed`);
  const ann = await Announcement.findById(s.announcement);
  const fields = toModelFields(body, s.timezone);
  const before = describeRecurrence(s.toObject());
  const candidate = { ...s.toObject(), ...fields, _id: s._id };
  await validateCandidate(user, candidate, ann, now);

  await stopCurrent(s, 'Schedule edited', now);
  s.set(fields);
  s.revision += 1;
  s.status = 'scheduled';
  s.currentRun = null;
  s.updatedBy = user.id;
  s.lastPlannedAt = now;
  s.changes.push({ at: now, by: user.id, action: 'updated', detail: `${before} → ${describeRecurrence(s.toObject())}`.slice(0, 500) });
  await s.save();
  await planSchedule(s, now);
  await recordAudit(req, { action: 'schedule.update', entityType: 'Schedule', entityId: s._id, message: `Edited schedule of "${ann?.title}" (revision ${s.revision})`, metadata: { changed: Object.keys(fields) } });
  const full = await Schedule.findById(s._id).populate(POPULATE);
  emitSchedule('schedule:updated', full);
  nudgeWorker();
  return scheduleDTO(full, user);
}

export async function cancelSchedule(user, id, { reason = '' } = {}, req) {
  const now = new Date();
  const s = await Schedule.findById(id);
  if (!s) throw ApiError.notFound('Schedule not found');
  if (!LIVE.includes(s.status)) throw new ApiError(409, 'NOT_CANCELLABLE', `This schedule is already ${s.status}`);
  const removed = await stopCurrent(s, `Schedule cancelled${reason ? `: ${reason}` : ''}`, now);
  s.status = 'cancelled';
  s.isActive = false;
  s.cancelledBy = user.id;
  s.cancelledAt = now;
  s.cancelReason = reason;
  s.nextOccurrence = { key: null, start: null, end: null };
  s.changes.push({ at: now, by: user.id, action: 'cancelled', detail: reason || 'Cancelled' });
  await s.save();
  await recordAudit(req, { action: 'schedule.cancel', entityType: 'Schedule', entityId: s._id, message: `Cancelled schedule${reason ? `: ${reason}` : ''}`, metadata: { removedContent: removed } });
  const full = await Schedule.findById(s._id).populate(POPULATE);
  emitSchedule('schedule:cancelled', full, { reason });
  return scheduleDTO(full, user);
}

// ------------------------------------------------------------------ reads

async function visibleScheduleFilter(user) {
  if (hasUserPermission(user, P.ANN_READ_ALL) || hasUserPermission(user, P.SCHEDULES_MANAGE)) return {};
  const own = await Announcement.find({ createdBy: user.id }).select('_id').lean();
  return { announcement: { $in: own.map((a) => a._id) } };
}

export async function getSchedule(user, id) {
  if (!mongoose.isValidObjectId(id)) throw ApiError.notFound('Schedule not found');
  const s = await Schedule.findOne({ _id: id, ...(await visibleScheduleFilter(user)) }).populate(POPULATE);
  if (!s) throw ApiError.notFound('Schedule not found');
  const [runs, deliveries] = await Promise.all([
    ScheduleRun.find({ schedule: s._id }).sort({ start: -1, revision: -1 }).limit(100).lean(),
    PublishingLog.find({ schedule: s._id }).sort({ createdAt: -1 }).limit(50).populate([{ path: 'screen', select: 'name code slug' }]).lean(),
  ]);
  const now = new Date();
  const upcoming = LIVE.includes(s.status) ? occurrencesBetween(s.toObject(), now, new Date(now.getTime() + 60 * 86_400_000), { limit: 10 }) : [];
  return {
    ...scheduleDTO(s, user),
    runs: runs.map(runDTO),
    upcoming: upcoming.map((o) => ({ key: o.key, start: o.start, end: o.end })),
    deliveries: deliveries.map((d) => ({ _id: String(d._id), screen: d.screen?.name || '', state: d.state, trigger: d.trigger, isSimulated: d.isSimulated, errorCode: d.errorCode, createdAt: d.createdAt })),
  };
}

const VIEW_STATUSES = {
  upcoming: ['scheduled'],
  active: ['active'],
  completed: ['completed'],
  cancelled: ['cancelled'],
};

export async function listSchedules(user, { page = 1, limit = 20, view, status, screen, announcement, search }) {
  const filter = { ...(await visibleScheduleFilter(user)) };
  if (view === 'failed') filter.lastRunStatus = 'failed';
  else if (view && VIEW_STATUSES[view]) filter.status = { $in: VIEW_STATUSES[view] };
  if (status?.length) filter.status = { $in: status };
  if (screen) filter.screens = screen;
  const and = [];
  if (announcement) and.push({ announcement });
  if (search) {
    const anns = await Announcement.find({ title: new RegExp(escapeRegex(search), 'i') }).select('_id').lean();
    and.push({ announcement: { $in: anns.map((a) => a._id) } });
  }
  if (and.length) filter.$and = and;
  const sort = view === 'upcoming' ? { 'nextOccurrence.start': 1 } : { updatedAt: -1 };
  const [items, total] = await Promise.all([
    Schedule.find(filter).sort(sort).skip((page - 1) * limit).limit(limit).populate(POPULATE),
    Schedule.countDocuments(filter),
  ]);
  return { items: items.map((s) => scheduleDTO(s, user)), meta: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) } };
}

/** Calendar: every occurrence (and emergency alert) between two dates, with its run status. */
export async function scheduleCalendar(user, { from, to, screen }) {
  const tz = env.collegeTimezone;
  const fromAt = wallToUtc(from, '00:00', tz);
  const toAt = wallToUtc(to, '23:59', tz);
  if (!fromAt || !toAt || toAt <= fromAt) throw ApiError.badRequest('Invalid date range');
  if (toAt - fromAt > 62 * 86_400_000) throw ApiError.badRequest('The calendar range can be at most 62 days');
  const filter = { ...(await visibleScheduleFilter(user)), status: { $ne: 'cancelled' }, startDate: { $lte: to }, endDate: { $gte: from } };
  if (screen) filter.screens = screen;
  const schedules = await Schedule.find(filter).populate(POPULATE).limit(500);
  const runs = await ScheduleRun.find({ schedule: { $in: schedules.map((s) => s._id) }, start: { $lt: toAt }, end: { $gt: fromAt } }).lean();
  const runOf = new Map(runs.map((r) => [`${r.schedule}:${r.revision}:${r.occurrenceKey}`, r]));
  const now = new Date();
  const events = [];
  for (const s of schedules) {
    const plain = s.toObject();
    for (const o of occurrencesBetween(plain, fromAt, toAt, { limit: 400 })) {
      const r = runOf.get(`${s._id}:${s.revision}:${o.key}`);
      const status = r?.status && r.status !== 'pending' ? r.status : o.end <= now ? (s.status === 'completed' ? 'expired' : 'missed') : o.start <= now ? 'due' : 'upcoming';
      events.push({
        kind: 'schedule',
        scheduleId: String(s._id),
        runId: r ? String(r._id) : null,
        title: s.announcement?.title || '',
        isEmergency: Boolean(s.announcement?.isEmergency),
        start: o.start,
        end: o.end,
        status,
        priority: s.priority,
        conflictPolicy: s.conflictPolicy,
        screens: s.screens.map((x) => ({ _id: String(x._id), name: x.name })),
        recurrenceLabel: describeRecurrence(plain),
      });
    }
  }
  // Emergency alerts in range (shown on top of everything)
  if (hasUserPermission(user, P.EMERGENCY_READ)) {
    const alerts = await EmergencyAlert.find({ startAt: { $lt: toAt }, endAt: { $gt: fromAt }, status: { $in: ['approved', 'scheduled', 'active', 'expired', 'cancelled'] } })
      .populate({ path: 'targetScreens', select: 'name' })
      .lean();
    for (const a of alerts) {
      if (screen && !a.targetScreens.some((x) => String(x._id) === String(screen))) continue;
      events.push({ kind: 'emergency', alertId: String(a._id), title: a.title, severity: a.severity, start: a.startAt, end: a.cancelledAt && a.cancelledAt < a.endAt ? a.cancelledAt : a.endAt, status: a.status, screens: a.targetScreens.map((x) => ({ _id: String(x._id), name: x.name })) });
    }
  }
  events.sort((a, b) => new Date(a.start) - new Date(b.start));
  return { from, to, timezone: tz, events };
}

export async function scheduleDashboard(user) {
  const now = new Date();
  const visible = await visibleScheduleFilter(user);
  const scheduleIds = visible.announcement ? (await Schedule.find(visible).select('_id').lean()).map((s) => s._id) : null;
  const runScope = scheduleIds ? { schedule: { $in: scheduleIds } } : {};
  const weekAgo = new Date(now.getTime() - 7 * 86_400_000);
  const monthAgo = new Date(now.getTime() - 30 * 86_400_000);
  const [upcoming, active, expired, failed, counts] = await Promise.all([
    Schedule.find({ ...visible, status: 'scheduled', 'nextOccurrence.start': { $gt: now } }).sort({ 'nextOccurrence.start': 1 }).limit(10).populate(POPULATE),
    ScheduleRun.find({ ...runScope, status: 'active' }).sort({ end: 1 }).limit(20).lean(),
    ScheduleRun.find({ ...runScope, status: { $in: ['expired', 'missed'] }, end: { $gte: weekAgo } }).sort({ end: -1 }).limit(20).lean(),
    ScheduleRun.find({ ...runScope, status: 'failed', start: { $gte: monthAgo } }).sort({ start: -1 }).limit(20).lean(),
    Promise.all([
      Schedule.countDocuments({ ...visible, status: 'scheduled' }),
      ScheduleRun.countDocuments({ ...runScope, status: 'active' }),
      ScheduleRun.countDocuments({ ...runScope, status: { $in: ['expired', 'missed'] }, end: { $gte: weekAgo } }),
      ScheduleRun.countDocuments({ ...runScope, status: 'failed', start: { $gte: monthAgo } }),
    ]),
  ]);
  return {
    counts: { upcoming: counts[0], active: counts[1], expired7d: counts[2], failed30d: counts[3] },
    upcoming: upcoming.map((s) => scheduleDTO(s, user)),
    active: active.map(runDTO),
    expired: expired.map(runDTO),
    failed: failed.map(runDTO),
    queue: hasUserPermission(user, P.SCHEDULES_MANAGE) ? await queue.counts() : undefined,
    generatedAt: now,
  };
}

/** Preview: would this schedule conflict? (used by the form before saving) */
export async function previewConflicts(user, body) {
  const ann = await Announcement.findById(body.announcementId);
  if (!ann) throw ApiError.notFound('Announcement not found');
  const fields = toModelFields(body, env.collegeTimezone);
  const candidate = { _id: body.excludeId || new mongoose.Types.ObjectId(), announcement: ann._id, timezone: env.collegeTimezone, recurrence: { type: 'none' }, priority: 50, conflictPolicy: 'exclusive', ...fields };
  const problems = scheduleProblems(candidate);
  const conflicts = problems.length ? [] : await Schedule.findConflicts(candidate);
  const now = new Date();
  return {
    problems,
    outsideApprovedWindow: problems.length ? null : outsideApprovedWindow(candidate, ann),
    conflicts: conflicts.map((c) => ({ scheduleId: String(c.schedule._id), title: c.schedule.announcement?.title || '', screens: c.screens, overlapStart: c.overlap.start, overlapEnd: c.overlap.end })),
    preview: problems.length ? [] : occurrencesBetween(candidate, now, new Date(now.getTime() + 60 * 86_400_000), { limit: 10 }).map((o) => ({ key: o.key, start: o.start, end: o.end })),
    recurrenceLabel: describeRecurrence(candidate),
  };
}

// ------------------------------------------------------------------ worker wiring

registerJobHandler('schedule.activate', (payload, { now }) => activateOccurrence(payload, now));
registerJobHandler('schedule.expire', (payload, { now }) => expireOccurrence(payload, now));

// Automatic re-delivery of a failed scheduled/emergency delivery (retried with backoff).
registerJobHandler('delivery.retry', async ({ contentId }, { now }) => {
  const r = await retryContentIfNeeded(contentId, now);
  if (r.retried && [D.FAILED, D.UNKNOWN].includes(r.state)) {
    const err = new Error(`Delivery still ${r.state}; will retry`);
    throw err; // → exponential backoff until DELIVERY_RETRY_LIMIT attempts
  }
  await markRunsRecovered([contentId]);
  return r;
});

// Gateway offline recovery: when a gateway reconnects, deliver what it missed.
registerJobHandler('gateway.redeliver', async ({ gatewayId }, { now }) => {
  const r = await redeliverForGateway(gatewayId, now);
  await markRunsRecovered(r.contentIds || []);
  return { redelivered: r.redelivered, states: r.states || [] };
});

async function markRunsRecovered(contentIds) {
  const contents = await DisplayContent.find({ _id: { $in: contentIds }, scheduleRun: { $ne: null } }).select('scheduleRun lastPublishingLog').lean();
  for (const c of contents) {
    const log = await PublishingLog.findById(c.lastPublishingLog).select('state').lean();
    if (log && ![D.FAILED, D.UNKNOWN].includes(log.state)) {
      await ScheduleRun.updateOne({ _id: c.scheduleRun, status: 'failed' }, { $set: { status: 'active', error: 'Recovered by an automatic re-delivery' } });
    }
  }
}

onGatewayConnected(async (gatewayId, at) => {
  await queue.add('gateway.redeliver', { uniqueKey: `gw-redeliver:${gatewayId}:${at.getTime()}`, payload: { gatewayId: String(gatewayId) }, runAt: at, maxAttempts: 3 });
  nudgeWorker();
});

registerPlanner(planAllSchedules);

export { getWorkerId };
