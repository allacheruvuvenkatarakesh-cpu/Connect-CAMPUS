import { LOCKED_PUSH_TOPICS, MAX_DEVICES_PER_USER, PUSH_TOPICS } from '../config/constants.js';
import { env } from '../config/env.js';
import { queue, registerJobHandler, runDue } from '../jobs/scheduleWorker.js';
import { Announcement, EmergencyAlert, Notification, PushDevice, User } from '../models/index.js';
import { emitToUser } from '../socket/index.js';
import { ApiError } from '../utils/ApiError.js';
import { decryptSecret, encryptSecret } from '../utils/secretBox.js';
import { recordAudit } from './auditService.js';
import {
  buildPushPayload,
  deviceLabelFromUserAgent,
  endpointHash,
  mergePreferences,
  normalisePreferences,
  platformFromUserAgent,
  priorityForAnnouncement,
  pushDecision,
  recipientFilterForAnnouncement,
  topicForNotification,
  validateSubscription,
} from './pushPolicy.js';
import { createPushProvider } from './pushProvider.js';

/**
 * Phase 10: device registration, notification preferences and push delivery.
 *
 * Flow: something calls notifyUsers() (or a broadcast below) → Notification documents are stored
 * (the in-app notification center, always) → a "push.deliver" job is queued → the schedule worker
 * runs it: preferences are checked per user, the payload is built WITHOUT confidential data and
 * sent to every active device → each Notification records what the push service answered.
 * Duplicates are prevented by unique job keys and by Notification.dedupeKey per recipient.
 */

let provider = null;
export function getPushProvider() {
  if (!provider) provider = createPushProvider(env.push);
  return provider;
}
/** Tests swap the provider (e.g. a WebPushProvider pointed at a local fake push service). */
export function setPushProvider(p) {
  provider = p;
}
export const pushEnabled = () => getPushProvider().name !== 'disabled';

export function pushConfig() {
  const p = getPushProvider();
  return {
    provider: p.name,
    enabled: p.name !== 'disabled',
    simulated: Boolean(p.simulated),
    vapidPublicKey: p.publicKey || null,
    topics: PUSH_TOPICS,
    lockedTopics: LOCKED_PUSH_TOPICS,
  };
}

// ------------------------------------------------------------------ devices

function deviceDTO(d, currentHash = null) {
  return {
    _id: String(d._id),
    label: d.label,
    platform: d.platform,
    endpointHost: d.endpointHost,
    language: d.language,
    isActive: d.isActive,
    disabledReason: d.disabledReason || '',
    createdAt: d.createdAt,
    lastSeenAt: d.lastSeenAt,
    lastSuccessAt: d.lastSuccessAt,
    lastFailureAt: d.lastFailureAt,
    lastFailureCode: d.lastFailureCode || '',
    current: Boolean(currentHash && d.endpointHash === currentHash),
  };
}

export async function listDevices(user, { endpoint } = {}) {
  const current = endpoint ? endpointHash(endpoint) : null;
  const devices = await PushDevice.find({ user: user.id }).sort({ isActive: -1, lastSeenAt: -1 }).lean();
  return devices.map((d) => deviceDTO(d, current));
}

/**
 * Register (or refresh) this browser's push subscription for the signed-in user.
 * - The same endpoint registered again updates the existing device (token refresh).
 * - previousEndpoint (from a pushsubscriptionchange) retires the old subscription.
 * - An endpoint registered by another account moves to this account (shared phone, new sign-in).
 * - At most MAX_DEVICES_PER_USER active devices: the least recently seen is retired.
 */
export async function registerDevice(user, body, req) {
  if (!pushEnabled()) throw new ApiError(503, 'PUSH_NOT_CONFIGURED', 'Push notifications are not configured on the server');
  const v = validateSubscription(body.subscription, { allowedHosts: env.push.allowedHosts, allowInsecure: env.push.allowInsecureEndpoints });
  if (!v.ok) throw new ApiError(400, v.error.code, v.error.message, [{ field: v.error.field, message: v.error.message }]);

  const hash = endpointHash(v.endpoint);
  const ua = req?.get?.('user-agent') || '';
  const box = encryptSecret(JSON.stringify({ endpoint: v.endpoint, keys: v.keys }), env.push.encryptionKey);
  const tokenVersion = user.tokenVersion ?? 0;
  const existing = await PushDevice.findOne({ endpointHash: hash }).lean();
  const now = new Date();
  const fields = {
    user: user.id,
    provider: 'webpush',
    endpointHost: v.host,
    subscription: box,
    label: (body.label || deviceLabelFromUserAgent(ua)).slice(0, 80),
    platform: body.platform || platformFromUserAgent(ua),
    language: body.language || 'en',
    tokenVersion,
    isActive: true,
    disabledReason: '',
    lastSeenAt: now,
    consecutiveFailures: 0,
  };
  const device = await PushDevice.findOneAndUpdate({ endpointHash: hash }, { $set: fields, $setOnInsert: { endpointHash: hash } }, { upsert: true, new: true }).lean();

  if (body.previousEndpoint && body.previousEndpoint !== v.endpoint) {
    await PushDevice.deleteOne({ endpointHash: endpointHash(body.previousEndpoint), user: user.id });
  }

  const active = await PushDevice.find({ user: user.id, isActive: true }).sort({ lastSeenAt: -1 }).select('_id').lean();
  if (active.length > MAX_DEVICES_PER_USER) {
    const extra = active.slice(MAX_DEVICES_PER_USER).map((d) => d._id);
    await PushDevice.updateMany({ _id: { $in: extra } }, { $set: { isActive: false, disabledReason: 'too_many_devices' } });
  }

  const reassigned = existing && String(existing.user) !== String(user.id);
  if (!existing || reassigned) {
    await recordAudit(req, {
      action: 'notification.device.register',
      entityType: 'PushDevice',
      entityId: device._id,
      message: `${reassigned ? 'Moved' : 'Registered'} push device "${device.label}" (${v.host})`,
      metadata: { platform: device.platform, host: v.host, reassigned: Boolean(reassigned) },
    });
  }
  return { device: deviceDTO(device, hash), created: !existing, reassigned: Boolean(reassigned) };
}

/** Remove a device (by endpoint, e.g. on sign-out, or by id from the device list). Own devices only. */
export async function unregisterDevice(user, { endpoint, deviceId }, req) {
  const filter = deviceId ? { _id: deviceId, user: user.id } : { endpointHash: endpointHash(endpoint), user: user.id };
  const d = await PushDevice.findOneAndDelete(filter).lean();
  if (!d) throw ApiError.notFound('Device not found');
  await recordAudit(req, {
    action: 'notification.device.unregister',
    entityType: 'PushDevice',
    entityId: d._id,
    message: `Removed push device "${d.label}"`,
    metadata: { platform: d.platform, host: d.endpointHost },
  });
  return { removed: true, _id: String(d._id) };
}

// ------------------------------------------------------------------ preferences

export async function getPreferences(user) {
  const u = await User.findById(user.id).select('notificationPreferences preferredLanguage').lean();
  if (!u) throw ApiError.notFound('User not found');
  return { preferences: normalisePreferences(u.notificationPreferences), language: u.preferredLanguage || 'en', push: pushConfig(), timezone: env.collegeTimezone };
}

export async function updatePreferences(user, body, req) {
  const u = await User.findById(user.id).select('notificationPreferences preferredLanguage');
  if (!u) throw ApiError.notFound('User not found');
  const before = normalisePreferences(u.notificationPreferences);
  const { preferences, error } = mergePreferences(before, body);
  if (error) throw new ApiError(400, error.code, error.message, [{ field: error.field, message: error.message }]);
  const changed = [];
  if (preferences.pushEnabled !== before.pushEnabled) changed.push('pushEnabled');
  for (const t of PUSH_TOPICS) if (preferences.topics[t] !== before.topics[t]) changed.push(`topics.${t}`);
  if (JSON.stringify(preferences.quietHours) !== JSON.stringify(before.quietHours)) changed.push('quietHours');
  if (body.language && body.language !== u.preferredLanguage) changed.push('language');

  u.notificationPreferences = { ...preferences, updatedAt: new Date() };
  if (body.language) u.preferredLanguage = body.language;
  await u.save();
  if (body.language) await PushDevice.updateMany({ user: user.id }, { $set: { language: body.language } });
  if (changed.length) {
    await recordAudit(req, { action: 'notification.preferences.update', entityType: 'User', entityId: user.id, message: 'Updated notification preferences', metadata: { changed } });
  }
  return { preferences: normalisePreferences(u.notificationPreferences), language: u.preferredLanguage, changed };
}

// ------------------------------------------------------------------ queueing

const BATCH = 200;

/** Queue push delivery for stored notifications (best effort: never breaks the caller). */
export async function queuePush(notifications) {
  const ids = notifications.filter((n) => n.push?.status === 'pending').map((n) => String(n._id));
  for (let i = 0; i < ids.length; i += BATCH) {
    const chunk = ids.slice(i, i + BATCH);
    try {
      await queue.add('push.deliver', { uniqueKey: `push:${chunk[0]}:${chunk.length}`, payload: { ids: chunk }, maxAttempts: 4 });
    } catch (err) {
      console.error('[push] could not queue delivery:', err.message);
    }
  }
}

/** Called when an announcement goes live (PUBLISHED). Queued once per announcement. */
export async function queueAnnouncementBroadcast(annId) {
  try {
    await queue.add('push.broadcast', { uniqueKey: `broadcast:announcement:${annId}`, payload: { announcementId: String(annId) }, maxAttempts: 4 });
  } catch (err) {
    console.error('[push] could not queue announcement broadcast:', err.message);
  }
}

/** Called when an emergency alert goes ACTIVE. Queued once per alert. */
export async function queueEmergencyBroadcast(alertId) {
  try {
    await queue.add('push.emergency', { uniqueKey: `broadcast:emergency:${alertId}`, payload: { alertId: String(alertId) }, maxAttempts: 4 });
    // Emergencies should not wait for the next worker poll.
    if (env.schedulerEnabled) setImmediate(() => runDue(new Date()).catch(() => {}));
  } catch (err) {
    console.error('[push] could not queue emergency broadcast:', err.message);
  }
}

// ------------------------------------------------------------------ broadcasts

/** Insert one notification per recipient, skipping recipients who already have this dedupeKey. */
async function insertForRecipients(userFilter, doc) {
  const created = [];
  const cursor = User.find(userFilter).select('_id').lean().cursor({ batchSize: 500 });
  let batch = [];
  const flush = async () => {
    if (!batch.length) return;
    const docs = batch.map((recipient) => ({ ...doc, recipient }));
    batch = [];
    try {
      created.push(...(await Notification.insertMany(docs, { ordered: false })));
    } catch (err) {
      // E11000 for recipients who already have it (a retried job): keep the ones that were inserted.
      if (err?.insertedDocs) created.push(...err.insertedDocs);
      else if (Array.isArray(err?.results)) created.push(...err.results.filter(Boolean));
      if (!(err?.code === 11000 || err?.writeErrors?.every?.((e) => e.code === 11000))) throw err;
    }
  };
  for await (const u of cursor) {
    batch.push(u._id);
    if (batch.length >= 500) await flush();
  }
  await flush();
  return created;
}

export async function broadcastAnnouncement(announcementId) {
  const ann = await Announcement.findById(announcementId).select('title content category priority isEmergency audience targetDepartments createdBy status languageVersions').lean();
  if (!ann) return { skipped: 'missing' };
  if (ann.status !== 'published') return { skipped: `status ${ann.status}` };
  const priority = priorityForAnnouncement(ann);
  const topic = topicForNotification({ type: 'announcement_new', category: ann.category });
  const created = await insertForRecipients(recipientFilterForAnnouncement(ann), {
    type: 'announcement_new',
    title: ann.title,
    message: (ann.content?.text || '').slice(0, 500),
    link: `/m/announcements/${ann._id}`,
    entityType: 'Announcement',
    entityId: ann._id,
    topic,
    priority,
    category: ann.category,
    dedupeKey: `announcement:${ann._id}`,
    push: { status: pushEnabled() ? 'pending' : 'disabled' },
  });
  for (const n of created) emitToUser(n.recipient, 'notification:new', { _id: String(n._id), type: n.type, title: n.title, link: n.link, priority: n.priority });
  await queuePush(created);
  return { recipients: created.length };
}

export async function broadcastEmergency(alertId, now = new Date()) {
  const a = await EmergencyAlert.findById(alertId).select('title message severity status startAt endAt').lean();
  if (!a) return { skipped: 'missing' };
  // Never announce an alert that is no longer live (a late retry must not look like a new emergency).
  if (a.status !== 'active' || new Date(a.endAt) <= now) return { skipped: `status ${a.status}` };
  const created = await insertForRecipients(
    { isActive: true },
    {
      type: 'emergency_alert',
      title: a.title,
      message: a.message,
      link: '/m',
      entityType: 'EmergencyAlert',
      entityId: a._id,
      topic: 'emergency',
      priority: 'emergency',
      category: 'emergency',
      dedupeKey: `emergency:${a._id}`,
      push: { status: pushEnabled() ? 'pending' : 'disabled' },
    },
  );
  for (const n of created) emitToUser(n.recipient, 'notification:new', { _id: String(n._id), type: n.type, title: n.title, link: n.link, priority: n.priority });
  await queuePush(created);
  return { recipients: created.length };
}

// ------------------------------------------------------------------ delivery

async function mapLimit(items, limit, fn) {
  const out = new Array(items.length);
  let i = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (i < items.length) {
      const idx = i;
      i += 1;
      out[idx] = await fn(items[idx], idx);
    }
  });
  await Promise.all(workers);
  return out;
}

function ttlFor(n, alertEnd, now) {
  if (n.priority !== 'emergency') return env.push.ttlSeconds;
  const untilEnd = alertEnd ? Math.floor((new Date(alertEnd) - now) / 1000) : env.push.emergencyTtlSeconds;
  return Math.max(60, Math.min(env.push.emergencyTtlSeconds, untilEnd));
}

/**
 * Send pushes for pending notifications. Idempotent: only notifications still "pending" are sent,
 * and each is moved to its final status right after its devices answered.
 * If EVERY device failed with a temporary error, the notification stays pending and the job
 * throws so the queue retries later (nothing was delivered, so a retry cannot duplicate).
 */
export async function deliverPushes(ids, now = new Date(), { force = false } = {}) {
  const p = getPushProvider();
  const notes = await Notification.find({ _id: { $in: ids }, 'push.status': 'pending' }).lean();
  if (!notes.length) return { sent: 0 };
  const userIds = [...new Set(notes.map((n) => String(n.recipient)))];
  const users = new Map(
    (await User.find({ _id: { $in: userIds } }).select('isActive tokenVersion notificationPreferences preferredLanguage').lean()).map((u) => [String(u._id), u]),
  );
  const devices = await PushDevice.find({ user: { $in: userIds }, isActive: true }).select('+subscription').lean();
  const byUser = new Map();
  for (const d of devices) {
    const u = users.get(String(d.user));
    if (!u || (u.tokenVersion ?? 0) !== (d.tokenVersion ?? 0)) continue; // sessions were revoked after registration
    if (!byUser.has(String(d.user))) byUser.set(String(d.user), []);
    byUser.get(String(d.user)).push(d);
  }
  const alertEnds = new Map();
  const alertIds = notes.filter((n) => n.entityType === 'EmergencyAlert' && n.entityId).map((n) => n.entityId);
  if (alertIds.length) {
    for (const a of await EmergencyAlert.find({ _id: { $in: alertIds } }).select('endAt status').lean()) alertEnds.set(String(a._id), a);
  }
  const annIds = notes.filter((n) => n.type === 'announcement_new' && n.entityId).map((n) => n.entityId);
  const teVersions = new Map();
  if (annIds.length) {
    for (const a of await Announcement.find({ _id: { $in: annIds } }).select('languageVersions').lean()) {
      const te = a.languageVersions?.te;
      if (te?.title) teVersions.set(String(a._id), { title: te.title, message: te.text || te.description || '' });
    }
  }

  let retryNeeded = false;
  const summary = { sent: 0, partial: 0, failed: 0, skipped: 0, noDevices: 0 };
  for (const n of notes) {
    const u = users.get(String(n.recipient));
    const finish = (status, extra = {}) =>
      Notification.updateOne({ _id: n._id, 'push.status': 'pending' }, { $set: { 'push.status': status, 'push.at': new Date(), ...extra } });
    if (!u || !u.isActive) {
      await finish('disabled');
      summary.skipped += 1;
      continue;
    }
    const alert = n.entityType === 'EmergencyAlert' ? alertEnds.get(String(n.entityId)) : null;
    if (alert && (alert.status !== 'active' || new Date(alert.endAt) <= now)) {
      await finish('expired'); // the alert ended before we could send: never push a stale emergency
      summary.skipped += 1;
      continue;
    }
    const topic = n.topic || topicForNotification(n);
    const decision = force ? { send: true } : pushDecision({ preferences: u.notificationPreferences, topic, priority: n.priority, now, timeZone: env.collegeTimezone, providerEnabled: p.name !== 'disabled' });
    if (!decision.send) {
      await finish(decision.status);
      summary.skipped += 1;
      continue;
    }
    const devs = byUser.get(String(n.recipient)) || [];
    if (!devs.length) {
      await finish('no_devices');
      summary.noDevices += 1;
      continue;
    }
    const results = await mapLimit(devs, env.push.concurrency, async (d) => {
      let sub;
      try {
        sub = JSON.parse(decryptSecret(d.subscription, env.push.encryptionKey));
      } catch {
        await PushDevice.updateOne({ _id: d._id }, { $set: { isActive: false, disabledReason: 'unreadable', lastFailureAt: new Date(), lastFailureCode: 'DECRYPT_FAILED' } });
        return { ok: false, retryable: false, code: 'DECRYPT_FAILED' };
      }
      const language = d.language || u.preferredLanguage || 'en';
      const ttl = ttlFor(n, alert?.endAt, now);
      const payload = buildPushPayload(n, { language, ttlSeconds: ttl, now, localized: teVersions.get(String(n.entityId)) });
      const r = await p.send(sub, payload, { ttlSeconds: ttl, urgency: n.priority === 'emergency' ? 'high' : n.priority === 'high' ? 'normal' : 'low' });
      if (r.ok) {
        await PushDevice.updateOne({ _id: d._id }, { $set: { lastSuccessAt: new Date(), consecutiveFailures: 0 } });
      } else if (r.gone) {
        // The browser unsubscribed or the subscription expired: forget it.
        await PushDevice.deleteOne({ _id: d._id });
      } else {
        const failures = (d.consecutiveFailures || 0) + 1;
        const disable = failures >= env.push.maxConsecutiveFailures;
        await PushDevice.updateOne(
          { _id: d._id },
          { $set: { lastFailureAt: new Date(), lastFailureCode: r.code, consecutiveFailures: failures, ...(disable ? { isActive: false, disabledReason: 'too_many_failures' } : {}) } },
        );
      }
      return r;
    });
    const accepted = results.filter((r) => r.ok).length;
    const failed = results.length - accepted;
    if (!accepted && results.every((r) => r.retryable)) {
      retryNeeded = true; // stays pending; the job is retried
      continue;
    }
    const status = accepted === results.length ? 'sent' : accepted ? 'partial' : 'failed';
    await finish(status, { 'push.devices': results.length, 'push.accepted': accepted, 'push.failed': failed });
    summary[status === 'sent' ? 'sent' : status === 'partial' ? 'partial' : 'failed'] += 1;
  }
  if (retryNeeded) {
    const err = new Error('Every device failed temporarily; will retry');
    err.retry = true;
    throw err;
  }
  return summary;
}

/**
 * After the last retry a notification may still be pending: mark it failed so its status is honest.
 * (Runs from the push.deliver job on its final attempt.)
 */
async function deliverWithFinalAttempt(payload, { job, now }) {
  try {
    return await deliverPushes(payload.ids, now);
  } catch (err) {
    if (job && job.attempts >= job.maxAttempts) {
      await Notification.updateMany({ _id: { $in: payload.ids }, 'push.status': 'pending' }, { $set: { 'push.status': 'failed', 'push.at': new Date() } });
      return { gaveUp: true };
    }
    throw err;
  }
}

/** Send a test push to the signed-in user's own devices (Profile → Notifications). */
export async function sendTestPush(user, req) {
  if (!pushEnabled()) throw new ApiError(503, 'PUSH_NOT_CONFIGURED', 'Push notifications are not configured on the server');
  const count = await PushDevice.countDocuments({ user: user.id, isActive: true });
  if (!count) throw new ApiError(409, 'NO_DEVICES', 'This account has no device registered for notifications');
  const [n] = await Notification.insertMany([
    { recipient: user.id, type: 'system', title: 'Test notification', message: 'Notifications are working on this device.', link: '/m/settings', topic: 'important', priority: 'normal', push: { status: 'pending' } },
  ]);
  // A test must reach the device even if topics are off or it is quiet hours (the user asked for it).
  // It contains no personal data.
  const summary = await deliverPushes([n._id], new Date(), { force: true });
  const fresh = await Notification.findById(n._id).lean();
  await recordAudit(req, { action: 'notification.test', entityType: 'Notification', entityId: n._id, message: 'Sent a test push to own devices', metadata: { ...fresh.push } });
  return { push: fresh.push, provider: getPushProvider().name, simulated: Boolean(getPushProvider().simulated), summary };
}

registerJobHandler('push.deliver', deliverWithFinalAttempt);
registerJobHandler('push.broadcast', ({ announcementId }) => broadcastAnnouncement(announcementId));
registerJobHandler('push.emergency', ({ alertId }, { now }) => broadcastEmergency(alertId, now));
