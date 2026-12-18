import { archiveConnection, createConnection, dashboard as erpDashboard, getConnection, listConnections, testConnection, updateConnection } from '../services/erp/erpConnectionService.js';
import { createDraftFromRecord, getRecordDetail, listRecords, setIgnored, toRecordDTO } from '../services/erp/erpDraftService.js';
import { getSyncRun, syncConnection, syncHistory } from '../services/erp/erpSyncService.js';
import { ok, paginationMeta } from '../utils/apiResponse.js';
import { ApiError } from '../utils/ApiError.js';

/** Phase 8 — ERP integration HTTP handlers. Services do the work; nothing here publishes. */

// GET /api/erp/dashboard
export async function dashboard(_req, res) {
  return ok(res, await erpDashboard());
}

// GET /api/erp/connections
export async function list(req, res) {
  return ok(res, await listConnections({ includeArchived: req.query.includeArchived === 'true' }));
}

// GET /api/erp/connections/:id
export async function get(req, res) {
  return ok(res, await getConnection(req.params.id));
}

// POST /api/erp/connections
export async function create(req, res) {
  return ok(res, await createConnection(req.user, req.body, req), undefined, 201);
}

// PUT /api/erp/connections/:id
export async function update(req, res) {
  return ok(res, await updateConnection(req.user, req.params.id, req.body, req));
}

// DELETE /api/erp/connections/:id  (archive: erases the stored secret, keeps history)
export async function archive(req, res) {
  return ok(res, await archiveConnection(req.user, req.params.id, req));
}

// POST /api/erp/test-connection
export async function test(req, res) {
  return ok(res, await testConnection(req.user, req.body, req));
}

// POST /api/erp/sync   (manual)
export async function sync(req, res) {
  const run = await syncConnection(req.body.connectionId, { trigger: 'manual', user: req.user, req, types: req.body.types || null });
  if (run.status === 'failed') {
    throw new ApiError(502, 'ERP_SYNC_FAILED', run.message || 'The ERP synchronisation failed', { run });
  }
  return ok(res, run);
}

// GET /api/erp/sync-history
export async function history(req, res) {
  const { items, total, page, limit } = await syncHistory(req.validatedQuery);
  return ok(res, items, paginationMeta({ page, limit }, total));
}

// GET /api/erp/sync-history/:id
export async function historyItem(req, res) {
  return ok(res, await getSyncRun(req.params.id));
}

// GET /api/erp/imported-records
export async function records(req, res) {
  const { items, total, page, limit } = await listRecords(req.validatedQuery);
  return ok(res, items, paginationMeta({ page, limit }, total));
}

// GET /api/erp/records/:id   (record + draft preview + approval status)
export async function record(req, res) {
  return ok(res, await getRecordDetail(req.user, req.params.id));
}

// POST /api/erp/records/:id/create-announcement   (creates a DRAFT only)
export async function createAnnouncement(req, res) {
  const { announcement, warnings } = await createDraftFromRecord(req.user, req.params.id, req.body, req);
  return ok(res, { announcement, warnings }, undefined, 201);
}

// POST /api/erp/records/:id/ignore
export async function ignore(req, res) {
  return ok(res, toRecordDTO(await setIgnored(req.user, req.params.id, req.body.ignored, req)));
}
