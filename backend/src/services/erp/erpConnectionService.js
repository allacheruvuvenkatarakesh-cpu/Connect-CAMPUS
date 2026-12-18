/**
 * ERP connections (Phase 8): create/update/archive, credentials, connection tests, dashboard.
 * Secrets: written once (encrypted) or referenced by environment-variable name; never returned.
 */
import { ERP_DATA_TYPES } from '../../config/constants.js';
import { env } from '../../config/env.js';
import { Announcement, ErpConnection, ErpRecord, ErpSyncRun } from '../../models/index.js';
import { ApiError } from '../../utils/ApiError.js';
import { decryptSecret, encryptSecret, parseKey } from '../../utils/secretBox.js';
import { recordAudit } from '../auditService.js';
import { ErpError, assertBaseUrl, createAdapter } from './erpClient.js';
import { CRED_ENV_RE, ERP_FIELDS, isSafePath, safeErrorMessage, unknownMappedFields } from './erpPolicy.js';
import { MOCK_PATHS } from './mockErpData.js';

export const encryptionAvailable = () => Boolean(parseKey(env.erp.encryptionKey));

/** Names (never values) of ERP_CRED_* variables present on the server. */
export function availableCredentialEnvs() {
  return Object.keys(process.env).filter((k) => CRED_ENV_RE.test(k) && process.env[k]).sort();
}

// ---------------------------------------------------------------- DTO

function connectionState(c) {
  if (!c.isActive) return 'inactive';
  if (c.mode === 'mock') return c.lastTest?.ok === false || c.lastSyncStatus === 'failed' ? 'mock_error' : 'mock';
  if (c.lastSyncStatus === 'failed' || c.lastTest?.ok === false) return 'error';
  if (c.liveVerifiedAt && c.lastTest?.ok) return 'connected';
  return 'not_verified';
}

function credentialInfo(c) {
  const a = c.auth || {};
  if (c.mode === 'mock' || a.type === 'none') return { source: 'none', available: true };
  if (a.credentialEnv) return { source: 'env', available: Boolean(process.env[a.credentialEnv]) };
  if (a.secretUpdatedAt) return { source: 'stored', available: encryptionAvailable() };
  return { source: 'missing', available: false };
}

export function toConnectionDTO(c) {
  const o = typeof c.toObject === 'function' ? c.toObject() : c;
  const cred = credentialInfo(o);
  return {
    _id: o._id,
    name: o.name,
    mode: o.mode,
    vendor: o.vendor,
    baseUrl: o.mode === 'mock' ? '' : o.baseUrl,
    testPath: o.testPath,
    auth: {
      type: o.auth?.type || 'none',
      headerName: o.auth?.headerName || 'X-API-Key',
      username: o.auth?.username || '',
      credentialEnv: o.auth?.credentialEnv || '',
      hasStoredSecret: Boolean(o.auth?.secretUpdatedAt) && !o.auth?.credentialEnv,
      secretUpdatedAt: o.auth?.secretUpdatedAt || null,
      credentialSource: cred.source,
      credentialAvailable: cred.available,
    },
    endpoints: (o.endpoints || []).map((e) => ({
      type: e.type,
      path: e.path,
      enabled: e.enabled,
      itemsPath: e.itemsPath || '',
      fieldMap: e.fieldMap instanceof Map ? Object.fromEntries(e.fieldMap) : e.fieldMap || {},
    })),
    syncIntervalMinutes: o.syncIntervalMinutes,
    autoDraftTypes: o.autoDraftTypes || [],
    translateToTelugu: Boolean(o.translateToTelugu),
    mockScenario: o.mockScenario,
    isActive: o.isActive,
    archivedAt: o.archivedAt,
    lastTest: o.lastTest,
    liveVerifiedAt: o.liveVerifiedAt,
    verifiedLive: o.mode === 'rest' && Boolean(o.liveVerifiedAt) && o.lastTest?.ok === true,
    state: connectionState(o),
    lastSyncAt: o.lastSyncAt,
    lastSyncStatus: o.lastSyncStatus,
    lastSuccessfulSyncAt: o.lastSuccessfulSyncAt,
    consecutiveFailures: o.consecutiveFailures,
    syncing: Boolean(o.syncLock?.until && new Date(o.syncLock.until) > new Date()),
    createdAt: o.createdAt,
    updatedAt: o.updatedAt,
  };
}

// ---------------------------------------------------------------- credentials

/** Decrypt / read the credential for a connection loaded with +auth.encryptedSecret. */
export function resolveSecret(c) {
  const a = c.auth || {};
  if (c.mode === 'mock' || !a.type || a.type === 'none') return '';
  if (a.credentialEnv) {
    const v = process.env[a.credentialEnv];
    if (!v) throw new ErpError(400, 'ERP_CREDENTIAL_MISSING', `The server environment variable ${a.credentialEnv} is not set`);
    return v;
  }
  if (a.encryptedSecret?.data) {
    try {
      return decryptSecret(a.encryptedSecret, env.erp.encryptionKey);
    } catch {
      throw new ErpError(500, 'ERP_CREDENTIAL_UNREADABLE', 'The stored ERP credential cannot be decrypted (was ERP_ENCRYPTION_KEY changed?). Enter it again.');
    }
  }
  throw new ErpError(400, 'ERP_CREDENTIAL_MISSING', 'No credential is configured for this ERP connection');
}

export const loadWithSecret = (id) => ErpConnection.findById(id).select('+auth.encryptedSecret');

// ---------------------------------------------------------------- create / update

const defaultMockEndpoints = () => ERP_DATA_TYPES.map((type) => ({ type, path: MOCK_PATHS[type], enabled: true, itemsPath: '', fieldMap: {} }));

function checkEndpoints(endpoints) {
  const errors = [];
  const seen = new Set();
  endpoints.forEach((e, i) => {
    if (seen.has(e.type)) errors.push({ field: `endpoints.${i}.type`, message: `Only one ${e.type} endpoint is allowed` });
    seen.add(e.type);
    if (!isSafePath(e.path)) errors.push({ field: `endpoints.${i}.path`, message: 'Must start with "/" and stay on the ERP server (no "..", no full URLs)' });
    const unknown = unknownMappedFields(e.type, e.fieldMap || {});
    if (unknown.length) errors.push({ field: `endpoints.${i}.fieldMap`, message: `Unknown field(s) for ${e.type}: ${unknown.join(', ')}. Known: ${ERP_FIELDS[e.type].join(', ')}` });
  });
  if (errors.length) throw new ApiError(400, 'VALIDATION_ERROR', 'Check the ERP endpoints', errors);
}

/** Apply a validated body (create or update) to a connection document. Returns changed field names. */
function applyConfig(conn, body, { isNew }) {
  const changed = [];
  const set = (path, value) => {
    if (value === undefined) return;
    const before = JSON.stringify(conn.get(path));
    conn.set(path, value);
    if (JSON.stringify(conn.get(path)) !== before) changed.push(path);
  };
  set('name', body.name);
  set('mode', body.mode);
  set('vendor', body.vendor);
  set('baseUrl', body.baseUrl);
  set('testPath', body.testPath);
  if (body.auth) {
    set('auth.type', body.auth.type);
    set('auth.headerName', body.auth.headerName);
    set('auth.username', body.auth.username);
    if (body.auth.credentialEnv !== undefined) {
      set('auth.credentialEnv', body.auth.credentialEnv);
      if (body.auth.credentialEnv) {
        conn.set('auth.encryptedSecret', null);
        conn.set('auth.secretUpdatedAt', null);
      }
    }
    if (body.auth.secret) {
      if (!encryptionAvailable()) {
        throw new ApiError(400, 'ERP_ENCRYPTION_UNAVAILABLE', 'Set ERP_ENCRYPTION_KEY on the server to store secrets, or use an ERP_CRED_* environment variable', [{ field: 'auth.secret', message: 'Encryption key not configured' }]);
      }
      conn.set('auth.encryptedSecret', encryptSecret(body.auth.secret, env.erp.encryptionKey));
      conn.set('auth.secretUpdatedAt', new Date());
      conn.set('auth.credentialEnv', '');
      changed.push('auth.secret');
    } else if (body.auth.clearSecret) {
      conn.set('auth.encryptedSecret', null);
      conn.set('auth.secretUpdatedAt', null);
      changed.push('auth.secret');
    }
  }
  if (body.endpoints !== undefined) {
    checkEndpoints(body.endpoints);
    set('endpoints', body.endpoints);
  }
  if (isNew && conn.mode === 'mock' && !conn.endpoints.length) conn.set('endpoints', defaultMockEndpoints());
  set('syncIntervalMinutes', body.syncIntervalMinutes);
  set('autoDraftTypes', body.autoDraftTypes);
  set('translateToTelugu', body.translateToTelugu);
  set('mockScenario', body.mockScenario);
  set('isActive', body.isActive);

  if (conn.mode === 'rest') {
    if (!conn.baseUrl) throw new ApiError(400, 'VALIDATION_ERROR', 'A REST connection needs the ERP base URL', [{ field: 'baseUrl', message: 'Required' }]);
    assertBaseUrl(conn.baseUrl);
    if (!conn.endpoints.length) throw new ApiError(400, 'VALIDATION_ERROR', 'Add at least one ERP endpoint', [{ field: 'endpoints', message: 'Required' }]);
    const a = conn.auth;
    if (a.type !== 'none' && !a.credentialEnv && !a.secretUpdatedAt) {
      throw new ApiError(400, 'VALIDATION_ERROR', 'Choose where the ERP credential comes from', [{ field: 'auth', message: 'Enter the secret (stored encrypted) or the name of an ERP_CRED_* environment variable' }]);
    }
    if (a.type === 'basic' && !a.username) throw new ApiError(400, 'VALIDATION_ERROR', 'Basic authentication needs a username', [{ field: 'auth.username', message: 'Required' }]);
  }
  if (conn.syncIntervalMinutes && conn.syncIntervalMinutes < env.erp.minSyncIntervalMinutes) {
    throw new ApiError(400, 'VALIDATION_ERROR', `Scheduled sync must be at least every ${env.erp.minSyncIntervalMinutes} minutes (or 0 for manual)`, [{ field: 'syncIntervalMinutes', message: 'Too frequent' }]);
  }
  // Anything that changes WHERE or HOW we connect invalidates an earlier live verification.
  if (!isNew && changed.some((f) => ['mode', 'baseUrl', 'testPath', 'auth.type', 'auth.headerName', 'auth.username', 'auth.credentialEnv', 'auth.secret'].includes(f))) {
    conn.set('liveVerifiedAt', null);
    conn.set('lastTest', { at: null, ok: null, code: '', message: 'Settings changed — test the connection again', latencyMs: null });
  }
  return changed;
}

export async function listConnections({ includeArchived = false } = {}) {
  const rows = await ErpConnection.find(includeArchived ? {} : { archivedAt: null }).sort({ createdAt: 1 }).lean();
  return rows.map(toConnectionDTO);
}

export async function getConnection(id) {
  const c = await ErpConnection.findById(id).lean();
  if (!c) throw ApiError.notFound('ERP connection not found');
  return toConnectionDTO(c);
}

function duplicateName(err) {
  if (err?.code === 11000) throw new ApiError(409, 'DUPLICATE_NAME', 'Another ERP connection already has this name', [{ field: 'name', message: 'Already used' }]);
  throw err;
}

export async function createConnection(user, body, req) {
  const conn = new ErpConnection({ name: body.name, mode: body.mode || 'mock', createdBy: user.id, updatedBy: user.id });
  applyConfig(conn, body, { isNew: true });
  await conn.save().catch(duplicateName);
  await recordAudit(req, {
    action: 'erp.connection.create',
    entityType: 'ErpConnection',
    entityId: conn._id,
    message: `Created ERP connection "${conn.name}" (${conn.mode === 'mock' ? 'MOCK sample data' : 'REST'})`,
    metadata: { mode: conn.mode, endpoints: conn.endpoints.map((e) => e.type), credentialSource: credentialInfo(conn).source },
  });
  return toConnectionDTO(conn);
}

export async function updateConnection(user, id, body, req) {
  const conn = await loadWithSecret(id);
  if (!conn || conn.archivedAt) throw ApiError.notFound('ERP connection not found');
  const changed = applyConfig(conn, body, { isNew: false });
  conn.updatedBy = user.id;
  await conn.save().catch(duplicateName);
  await recordAudit(req, {
    action: 'erp.connection.update',
    entityType: 'ErpConnection',
    entityId: conn._id,
    message: `Updated ERP connection "${conn.name}"`,
    metadata: { changed }, // field NAMES only — never values or secrets
  });
  return toConnectionDTO(conn);
}

export async function archiveConnection(user, id, req) {
  const conn = await ErpConnection.findById(id);
  if (!conn || conn.archivedAt) throw ApiError.notFound('ERP connection not found');
  conn.isActive = false;
  conn.archivedAt = new Date();
  conn.updatedBy = user.id;
  conn.set('auth.encryptedSecret', null);
  conn.set('auth.secretUpdatedAt', null);
  await conn.save();
  await recordAudit(req, { action: 'erp.connection.archive', entityType: 'ErpConnection', entityId: conn._id, message: `Archived ERP connection "${conn.name}" (stored secret erased; imported records kept)` });
  return toConnectionDTO(conn);
}

// ---------------------------------------------------------------- connection test

/**
 * Test a saved connection ({ connectionId }) or unsaved settings ({ config }).
 * Only a successful test of a saved REST connection marks it as a verified LIVE ERP.
 */
export async function testConnection(user, { connectionId, config }, req, { fetchImpl } = {}) {
  let conn;
  let secret = '';
  let saved = null;
  if (connectionId) {
    saved = await loadWithSecret(connectionId);
    if (!saved || saved.archivedAt) throw ApiError.notFound('ERP connection not found');
    conn = saved.toObject();
  } else {
    conn = { mode: config.mode || 'rest', baseUrl: config.baseUrl || '', testPath: config.testPath || '', auth: { type: 'none', headerName: 'X-API-Key', username: '', ...(config.auth || {}) }, endpoints: config.endpoints || [], mockScenario: config.mockScenario || 'normal' };
    if (conn.mode === 'rest') {
      if (!conn.baseUrl) throw new ApiError(400, 'VALIDATION_ERROR', 'Enter the ERP base URL', [{ field: 'baseUrl', message: 'Required' }]);
      assertBaseUrl(conn.baseUrl);
      if (conn.endpoints.length) checkEndpoints(conn.endpoints);
    }
  }
  const started = new Date();
  let result;
  try {
    if (connectionId) secret = resolveSecret(saved);
    else if (conn.mode === 'rest' && conn.auth.type !== 'none') {
      if (config.auth?.secret) secret = config.auth.secret;
      else if (config.auth?.credentialEnv) secret = resolveSecret({ mode: 'rest', auth: { type: conn.auth.type, credentialEnv: config.auth.credentialEnv } });
      else throw new ErpError(400, 'ERP_CREDENTIAL_MISSING', 'Enter the secret or an ERP_CRED_* variable name to test');
    }
    const adapter = createAdapter(conn, secret, fetchImpl ? { fetchImpl } : {});
    const r = await adapter.test();
    result = { ...r, code: 'OK', message: r.mock ? 'MOCK connection works (built-in sample data — not a real ERP)' : `Connected to the ERP (${r.status}) in ${r.latencyMs} ms` };
  } catch (err) {
    if (!(err instanceof ApiError)) throw err;
    if (err.statusCode === 400 && !String(err.code).startsWith('ERP_CREDENTIAL')) throw err; // configuration error: answer 400
    result = { ok: false, mock: conn.mode === 'mock', code: err.code, message: safeErrorMessage(err.message, [secret]), latencyMs: null };
  }
  if (saved) {
    saved.lastTest = { at: started, ok: result.ok, code: result.code, message: result.message, latencyMs: result.latencyMs ?? null };
    if (saved.mode === 'rest') saved.liveVerifiedAt = result.ok ? started : null;
    await saved.save();
  }
  await recordAudit(req, {
    action: 'erp.connection.test',
    entityType: 'ErpConnection',
    entityId: saved?._id || null,
    outcome: result.ok ? 'success' : 'failure',
    message: `${saved ? `Tested "${saved.name}"` : 'Tested unsaved ERP settings'}: ${result.ok ? 'OK' : result.code}`,
    metadata: { mode: conn.mode, code: result.code, latencyMs: result.latencyMs ?? null },
  });
  return { ...result, verifiedLive: Boolean(saved && saved.mode === 'rest' && result.ok), connection: saved ? toConnectionDTO(saved) : null };
}

// ---------------------------------------------------------------- dashboard

export async function dashboard() {
  const [connections, recordAgg, runAgg, pendingDrafts, awaitingApproval, recentRuns, invalid, changed] = await Promise.all([
    ErpConnection.find({ archivedAt: null }).sort({ createdAt: 1 }).lean(),
    ErpRecord.aggregate([{ $match: { status: { $ne: 'removed' } } }, { $group: { _id: '$type', count: { $sum: 1 } } }]),
    ErpSyncRun.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
    Announcement.countDocuments({ 'erpSource.record': { $type: 'objectId' }, status: 'draft' }),
    Announcement.countDocuments({ 'erpSource.record': { $type: 'objectId' }, status: 'pending' }),
    ErpSyncRun.find().sort({ startedAt: -1 }).limit(10).populate('connection', 'name mode').populate('triggeredBy', 'name').lean(),
    ErpRecord.countDocuments({ status: 'invalid' }),
    ErpRecord.countDocuments({ changedSinceDraft: true }),
  ]);
  const runs = Object.fromEntries(runAgg.map((r) => [r._id, r.count]));
  const byType = Object.fromEntries(ERP_DATA_TYPES.map((t) => [t, 0]));
  for (const r of recordAgg) byType[r._id] = r.count;
  const lastSyncAt = connections.map((c) => c.lastSyncAt).filter(Boolean).sort((a, b) => b - a)[0] || null;
  return {
    connections: connections.map(toConnectionDTO),
    totals: {
      importedRecords: Object.values(byType).reduce((a, b) => a + b, 0),
      byType,
      invalidRecords: invalid,
      changedSinceDraft: changed,
      successfulSyncs: runs.success || 0,
      partialSyncs: runs.partial || 0,
      failedSyncs: runs.failed || 0,
      runningSyncs: runs.running || 0,
      pendingDrafts,
      awaitingApproval,
      lastSyncAt,
    },
    recentRuns: recentRuns.map(toRunDTO),
    environment: {
      encryptionAvailable: encryptionAvailable(),
      credentialEnvs: availableCredentialEnvs(),
      scheduledSyncEnabled: env.erp.syncEnabled && env.schedulerEnabled,
      minSyncIntervalMinutes: env.erp.minSyncIntervalMinutes,
    },
  };
}

export function toRunDTO(r) {
  return {
    _id: r._id,
    connection: r.connection && typeof r.connection === 'object' && r.connection.name ? { _id: r.connection._id, name: r.connection.name, mode: r.connection.mode } : r.connection,
    mode: r.mode,
    trigger: r.trigger,
    status: r.status,
    triggeredBy: r.triggeredBy && typeof r.triggeredBy === 'object' && r.triggeredBy.name ? { _id: r.triggeredBy._id, name: r.triggeredBy.name } : r.triggeredBy,
    attempt: r.attempt,
    startedAt: r.startedAt,
    finishedAt: r.finishedAt,
    durationMs: r.durationMs,
    counts: r.counts,
    perType: r.perType,
    failures: r.failures,
    message: r.message,
  };
}
