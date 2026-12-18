import * as approvals from '../services/approvalService.js';
import { ok } from '../utils/apiResponse.js';
import { assertObjectId } from '../utils/validators.js';

// GET /api/approvals/summary
export async function getSummary(req, res) {
  return ok(res, await approvals.approvalSummary(req.user));
}

// GET /api/approvals/pending
export async function getPending(req, res) {
  const { items, meta } = await approvals.pendingQueue(req.user, req.validatedQuery);
  return ok(res, items, meta);
}

// GET /api/approvals/history
export async function getHistory(req, res) {
  const { items, meta } = await approvals.approvalHistory(req.user, req.validatedQuery);
  return ok(res, items, meta);
}

// GET /api/approvals/:id
export async function getReview(req, res) {
  assertObjectId(req.params.id);
  return ok(res, await approvals.reviewDetail(req.user, req.params.id));
}

// POST /api/approvals/:id/approve
export async function approve(req, res) {
  assertObjectId(req.params.id);
  return ok(res, await approvals.approve(req.user, req.params.id, req.body, req));
}

// POST /api/approvals/:id/reject
export async function reject(req, res) {
  assertObjectId(req.params.id);
  return ok(res, await approvals.reject(req.user, req.params.id, req.body, req));
}
