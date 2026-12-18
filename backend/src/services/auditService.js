import { AuditLog } from '../models/AuditLog.js';

/**
 * Record an audit entry. Never throws: a failed audit write must not break the request,
 * but it is logged so operators notice.
 */
export async function recordAudit(req, { action, entityType, entityId = null, outcome = 'success', message = '', metadata = {}, actor } = {}) {
  try {
    await AuditLog.create({
      actor: actor !== undefined ? actor : req?.user?.id || null,
      actorRole: req?.user?.role || 'anonymous',
      action,
      entityType,
      entityId,
      outcome,
      message: String(message).slice(0, 500),
      metadata,
      ip: req?.ip || null,
      userAgent: req?.get?.('user-agent')?.slice(0, 300) || null,
    });
  } catch (err) {
    console.error('[audit] Failed to record audit entry:', action, err.message);
  }
}
