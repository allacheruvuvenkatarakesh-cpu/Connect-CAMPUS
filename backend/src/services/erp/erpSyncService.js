/**
 * ERP synchronisation (Phase 8).
 *
 *   syncConnection() ─ lock the connection (one sync at a time, lease survives crashes)
 *                    ─ for each enabled endpoint: fetch → map → validate → upsert records
 *                      (unique (connection,type,externalId); hash decides unchanged/updated)
 *                    ─ mark records the ERP no longer lists as "removed"
 *                    ─ optional automatic DRAFTS for eligible types (never submitted/published)
 *                    ─ ErpSyncRun history, connection health, audit, one notification per
 *                      failure streak (no duplicate notifications)
 *
 * Scheduled sync uses the Phase 6 persistent job queue: a planner enqueues one "erp.sync" job
 * per connection per interval slot (unique key), failed runs are retried with backoff, and runs
 * interrupted by a crash are closed as failed on the next planning pass.
 */
import { ERP_ANNOUNCEABLE_TYPES } from '../../config/constants.js';
import { env } from '../../config/env.js';
import { PERMISSIONS as P, hasPermission } from '../../config/permissions.js';
import { getWorkerId, queue, registerJobHandler, registerPlanner } from '../../jobs/scheduleWorker.js';
import { Department, ErpConnection, ErpRecord, ErpSyncRun, User } from '../../models/index.js';
import { ApiError } from '../../utils/ApiError.js';
import { recordAudit } from '../auditService.js';
import { notifyUsers } from '../notificationService.js';
import { ErpError, createAdapter } from './erpClient.js';
import { resolveSecret, toRunDTO } from './erpConnectionService.js';
import { createDraftFromRecord } from './erpDraftService.js';
import { applyFieldMap, hashData, safeErrorMessage, scheduledSlot, validateItem } from './erpPolicy.js';

const LOCK_MS = 10 * 60_000;
const STALE_RUN_MS = 15 * 60_000;
const MAX_AUTO_DRAFTS_PER_RUN = 25;

const emptyCounts = () => ({ fetched: 0, created: 0, updated: 0, unchanged: 0, invalid: 0, duplicates: 0, drafts: 0 });

async function acquireLock(id, now, owner) {
  return ErpConnection.findOneAndUpdate(
    { _id: id, archivedAt: null, isActive: true, $or: [{ 'syncLock.until': null }, { 'syncLock.until': { $lte: now } }] },
    { $set: { 'syncLock.owner': owner, 'syncLock.until': new Date(now.getTime() + LOCK_MS) } },
    { new: true },
  ).select('+auth.encryptedSecret');
}

const releaseLock = (id, owner) => ErpConnection.updateOne({ _id: id, 'syncLock.owner': owner }, { $set: { 'syncLock.owner': null, 'syncLock.until': null } });

/** Import one endpoint's items. Returns per-type counts and the ids of records that changed. */
async function importEndpoint(conn, endpoint, items, { run, departments, now }) {
  const counts = { type: endpoint.type, ...emptyCounts(), ok: true, error: '' };
  counts.fetched = items.length;
  const batch = [];
  const seen = new Set();
  for (const raw of items) {
    const mapped = applyFieldMap(raw, endpoint.fieldMap);
    const v = validateItem(endpoint.type, mapped);
    let key = v.externalId;
    if (!key) {
      // No usable id: keep one "invalid" row per distinct broken item so admins can see it.
      try {
        key = `invalid:${hashData(mapped ?? null).slice(0, 24)}`;
      } catch {
        key = `invalid:${batch.length}`;
      }
    }
    if (seen.has(key)) {
      counts.duplicates += 1;
      continue;
    }
    seen.add(key);
    batch.push({ key, v });
  }

  const existing = new Map(
    (await ErpRecord.find({ connection: conn._id, type: endpoint.type, externalId: { $in: batch.map((b) => b.key) } }).select('externalId hash version status announcement').lean()).map((r) => [r.externalId, r]),
  );
  const ops = [];
  const changedIds = [];
  for (const { key, v } of batch) {
    const old = existing.get(key);
    if (!v.ok) {
      counts.invalid += 1;
      const hash = hashData({ invalid: v.errors });
      ops.push({
        updateOne: {
          filter: { connection: conn._id, type: endpoint.type, externalId: key },
          update: {
            $set: { status: 'invalid', validationErrors: v.errors, hash, lastSeenAt: now, lastSyncRun: run._id, ...(old?.announcement ? { changedSinceDraft: true } : {}) },
            $setOnInsert: { data: {}, version: 1, firstSeenAt: now },
          },
          upsert: true,
        },
      });
      continue;
    }
    const hash = hashData(v.data);
    const dept = v.data.department || (endpoint.type === 'department' ? v.data.code : null);
    const department = dept ? departments.get(dept) || null : null;
    if (!old) {
      counts.created += 1;
      ops.push({ insertOne: { document: { connection: conn._id, type: endpoint.type, externalId: key, hash, version: 1, data: v.data, status: 'new', department, firstSeenAt: now, lastSeenAt: now, lastSyncRun: run._id } } });
    } else if (old.hash === hash && old.status !== 'removed' && old.status !== 'invalid') {
      counts.unchanged += 1;
      ops.push({ updateOne: { filter: { _id: old._id }, update: { $set: { lastSeenAt: now, lastSyncRun: run._id, ...(old.status === 'new' || old.status === 'updated' ? { status: 'unchanged' } : {}) } } } });
    } else {
      counts.updated += 1;
      changedIds.push(old._id);
      ops.push({
        updateOne: {
          filter: { _id: old._id },
          update: {
            $set: { hash, data: v.data, status: 'updated', validationErrors: [], department, lastSeenAt: now, lastSyncRun: run._id, ...(old.announcement ? { changedSinceDraft: true } : {}) },
            $inc: { version: 1 },
          },
        },
      });
    }
  }
  if (ops.length) {
    const res = await ErpRecord.bulkWrite(ops, { ordered: false });
    for (const id of Object.values(res.insertedIds || {})) changedIds.push(id);
  }
  // The ERP no longer lists these: mark them removed (only after a SUCCESSFUL fetch).
  const gone = { connection: conn._id, type: endpoint.type, externalId: { $nin: [...seen] }, status: { $ne: 'removed' } };
  await ErpRecord.updateMany({ ...gone, announcement: { $ne: null } }, { $set: { status: 'removed', changedSinceDraft: true, lastSyncRun: run._id } });
  await ErpRecord.updateMany({ ...gone, announcement: null }, { $set: { status: 'removed', lastSyncRun: run._id } });
  return { counts, changedIds };
}

async function managerIds() {
  const users = await User.find({ isActive: true }).select('_id role').lean();
  return users.filter((u) => hasPermission(u.role, P.ERP_MANAGE)).map((u) => u._id);
}

/** The user whose name automatic drafts are created under (must still be allowed to create). */
async function draftOwner(conn) {
  const u = await User.findById(conn.updatedBy || conn.createdBy).select('name email role department campus isActive').lean();
  if (!u?.isActive || !hasPermission(u.role, P.ANN_CREATE) || !hasPermission(u.role, P.ERP_MANAGE)) return null;
  return { id: u._id, name: u.name, email: u.email, role: u.role, department: u.department, campus: u.campus };
}

/**
 * Synchronise one connection.
 * @returns ErpSyncRun DTO. Throws 409 ERP_SYNC_IN_PROGRESS when another sync holds the lock.
 */
export async function syncConnection(connectionId, { trigger = 'manual', user = null, req = null, attempt = 1, now = new Date(), types = null, adapterOptions = {} } = {}) {
  const owner = `${getWorkerId()}:${Date.now()}:${Math.random().toString(36).slice(2, 8)}`;
  const conn = await acquireLock(connectionId, now, owner);
  if (!conn) {
    const exists = await ErpConnection.findById(connectionId).select('isActive archivedAt').lean();
    if (!exists || exists.archivedAt) throw ApiError.notFound('ERP connection not found');
    if (!exists.isActive) throw new ApiError(409, 'ERP_CONNECTION_INACTIVE', 'This ERP connection is switched off');
    throw new ApiError(409, 'ERP_SYNC_IN_PROGRESS', 'A synchronisation of this connection is already running');
  }
  const run = await ErpSyncRun.create({ connection: conn._id, mode: conn.mode, trigger, triggeredBy: user?.id || null, attempt, startedAt: now });
  const totals = emptyCounts();
  const perType = [];
  const failures = [];
  const changed = [];
  let secret = '';
  try {
    const endpoints = (conn.endpoints || []).filter((e) => e.enabled && (!types || types.includes(e.type)));
    if (!endpoints.length) throw new ErpError(400, 'ERP_NO_ENDPOINTS', 'No enabled endpoints to synchronise');
    secret = resolveSecret(conn);
    const adapter = createAdapter(conn.toObject(), secret, adapterOptions);
    const departments = new Map((await Department.find().select('code').lean()).map((d) => [String(d.code).toUpperCase(), d._id]));
    let retryable = false;
    for (const ep of endpoints) {
      try {
        const items = await adapter.fetchItems(ep);
        const { counts, changedIds } = await importEndpoint(conn, ep, items, { run, departments, now });
        perType.push(counts);
        for (const k of Object.keys(totals)) totals[k] += counts[k] || 0;
        changed.push(...changedIds);
      } catch (err) {
        if (!(err instanceof ApiError)) throw err;
        retryable ||= Boolean(err.retryable);
        const message = safeErrorMessage(err.message, [secret]);
        perType.push({ type: ep.type, ...emptyCounts(), ok: false, error: message });
        failures.push({ type: ep.type, code: err.code, message });
        // Credentials are shared by all endpoints: stop instead of hammering the ERP.
        if (err.code === 'ERP_AUTH_FAILED' || err.code === 'ERP_CREDENTIAL_MISSING') break;
      }
    }
    // Automatic drafts (only DRAFTS — a person still reviews and submits them).
    if (changed.length && conn.autoDraftTypes?.length) {
      const ownerUser = await draftOwner(conn);
      if (!ownerUser) {
        failures.push({ type: 'draft', code: 'ERP_DRAFT_OWNER', message: 'Automatic drafts skipped: the connection owner can no longer create announcements' });
      } else {
        const eligible = await ErpRecord.find({ _id: { $in: changed }, type: { $in: conn.autoDraftTypes.filter((t) => ERP_ANNOUNCEABLE_TYPES.includes(t)) }, status: { $in: ['new', 'updated'] }, ignored: false })
          .limit(MAX_AUTO_DRAFTS_PER_RUN)
          .select('_id');
        for (const r of eligible) {
          try {
            await createDraftFromRecord(ownerUser, r._id, { translate: conn.translateToTelugu }, null, { auto: true, now });
            totals.drafts += 1;
          } catch (err) {
            if (!['ERP_RECORD_EXPIRED', 'ERP_DRAFT_EXISTS'].includes(err.code)) failures.push({ type: 'draft', code: err.code || 'ERROR', message: safeErrorMessage(err.message) });
          }
        }
        if (totals.drafts) {
          await notifyUsers([ownerUser.id], { type: 'erp_drafts_created', title: `${totals.drafts} announcement draft(s) from the ERP`, message: `"${conn.name}" created drafts for review. They are not submitted or published.`, link: '/erp/records?status=draft_created', entityType: 'ErpSyncRun', entityId: run._id });
        }
      }
    }
    const failedEndpoints = perType.filter((p) => !p.ok).length;
    const status = failedEndpoints === 0 ? 'success' : failedEndpoints < endpoints.length && perType.some((p) => p.ok) ? 'partial' : 'failed';
    return await finish({ conn, run, status, totals, perType, failures, now, user, req, owner, retryable: status === 'failed' && retryable, message: failures[0]?.message || '' });
  } catch (err) {
    const message = safeErrorMessage(err.message, [secret]);
    failures.push({ type: 'sync', code: err.code || 'ERROR', message });
    return finish({ conn, run, status: 'failed', totals, perType, failures, now, user, req, owner, retryable: Boolean(err.retryable), message });
  }
}

async function finish({ conn, run, status, totals, perType, failures, now, user, req, owner, retryable, message }) {
  const finishedAt = new Date();
  run.set({ status, counts: totals, perType, failures: failures.slice(0, 50), finishedAt, durationMs: finishedAt - run.startedAt, message: message.slice(0, 300) });
  await run.save();
  const wasFailing = conn.consecutiveFailures > 0;
  const failures2 = status === 'failed' ? conn.consecutiveFailures + 1 : 0;
  await ErpConnection.updateOne(
    { _id: conn._id },
    {
      $set: {
        lastSyncAt: now,
        lastSyncStatus: status,
        consecutiveFailures: failures2,
        ...(status !== 'failed' ? { lastSuccessfulSyncAt: now } : {}),
      },
    },
  );
  await releaseLock(conn._id, owner);
  await recordAudit(req, {
    action: 'erp.sync',
    entityType: 'ErpSyncRun',
    entityId: run._id,
    actor: user?.id || null,
    outcome: status === 'failed' ? 'failure' : 'success',
    message: `ERP sync "${conn.name}" (${run.trigger}${conn.mode === 'mock' ? ', MOCK' : ''}): ${status} — ${totals.created} new, ${totals.updated} updated, ${totals.invalid} invalid`,
    metadata: { connection: String(conn._id), status, counts: totals, failures: failures.map((f) => f.code).slice(0, 10) },
  });
  // One notification when a connection STARTS failing (not on every retry) — no duplicates.
  if (status === 'failed' && !wasFailing) {
    await notifyUsers(await managerIds(), { type: 'erp_sync_failed', title: `ERP sync failed: ${conn.name}`, message: message || 'See the sync history', link: '/erp', entityType: 'ErpSyncRun', entityId: run._id });
  }
  const dto = toRunDTO(run.toObject());
  dto.retryable = retryable;
  return dto;
}

// ---------------------------------------------------------------- history & records

export async function syncHistory({ connection, status, page = 1, limit = 20 }) {
  const filter = {};
  if (connection) filter.connection = connection;
  if (status) filter.status = status;
  const [items, total] = await Promise.all([
    ErpSyncRun.find(filter).sort({ startedAt: -1 }).skip((page - 1) * limit).limit(limit).populate('connection', 'name mode').populate('triggeredBy', 'name').lean(),
    ErpSyncRun.countDocuments(filter),
  ]);
  return { items: items.map(toRunDTO), total, page, limit };
}

export async function getSyncRun(id) {
  const r = await ErpSyncRun.findById(id).populate('connection', 'name mode').populate('triggeredBy', 'name').lean();
  if (!r) throw ApiError.notFound('Sync run not found');
  return toRunDTO(r);
}

// ---------------------------------------------------------------- scheduling & recovery

/** Planner: close crashed runs; enqueue one scheduled sync per connection per interval slot. */
export async function planErpSyncs(now = new Date()) {
  const stale = await ErpSyncRun.updateMany(
    { status: 'running', startedAt: { $lt: new Date(now.getTime() - STALE_RUN_MS) } },
    { $set: { status: 'failed', finishedAt: now, message: 'Interrupted (the server stopped during the sync); it will run again at the next schedule' } },
  );
  if (!env.erp.syncEnabled) return { enqueued: 0, closedStale: stale.modifiedCount || 0 };
  const conns = await ErpConnection.find({ isActive: true, archivedAt: null, syncIntervalMinutes: { $gte: env.erp.minSyncIntervalMinutes } }).select('_id syncIntervalMinutes lastSyncAt').lean();
  let enqueued = 0;
  for (const c of conns) {
    const { slot, slotStart } = scheduledSlot(now, c.syncIntervalMinutes);
    if (c.lastSyncAt && new Date(c.lastSyncAt) >= slotStart) continue; // already synced in this slot (e.g. manually)
    const { created } = await queue.add('erp.sync', { uniqueKey: `erp.sync:${c._id}:${slot}`, payload: { connectionId: String(c._id) }, runAt: now, maxAttempts: 3, ref: String(c._id) });
    if (created) enqueued += 1;
  }
  return { enqueued, closedStale: stale.modifiedCount || 0 };
}

/** Job handler. Throws on a retryable failure so the queue retries with backoff (recovery). */
export async function runScheduledSync({ connectionId }, { job, now = new Date() } = {}) {
  let run;
  try {
    run = await syncConnection(connectionId, { trigger: job?.attempts > 1 ? 'retry' : 'scheduled', attempt: job?.attempts || 1, now });
  } catch (err) {
    if (err.code === 'ERP_SYNC_IN_PROGRESS') return { skipped: 'in_progress' };
    if (err.statusCode === 404 || err.code === 'ERP_CONNECTION_INACTIVE') return { skipped: err.code || 'not_found' };
    throw err;
  }
  if (run.status === 'failed' && run.retryable) {
    const e = new Error(`ERP sync failed: ${run.message}`);
    e.retry = true;
    throw e;
  }
  return { runId: String(run._id), status: run.status };
}

registerJobHandler('erp.sync', runScheduledSync);
registerPlanner(planErpSyncs);
