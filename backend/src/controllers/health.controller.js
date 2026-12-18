import fs from 'node:fs';
import { getDbState, isDbConnected } from '../config/db.js';
import { isScheduleWorkerRunning } from '../jobs/scheduleWorker.js';
import { ok } from '../utils/apiResponse.js';

const startedAt = new Date();
// Read once: in Docker the server is started with `node`, so npm_package_version is not set.
const VERSION = (() => {
  try {
    return JSON.parse(fs.readFileSync(new URL('../../package.json', import.meta.url), 'utf8')).version;
  } catch {
    return process.env.npm_package_version || 'unknown';
  }
})();
export const appVersion = () => VERSION;

/** GET /api/health — overall status (always 200 so dashboards can show "degraded"). */
export function getHealth(_req, res) {
  const db = getDbState();
  return ok(res, {
    status: db === 'connected' ? 'ok' : 'degraded',
    api: 'up',
    database: db,
    scheduler: isScheduleWorkerRunning() ? 'running' : 'stopped',
    uptimeSeconds: Math.round(process.uptime()),
    startedAt: startedAt.toISOString(),
    timestamp: new Date().toISOString(),
    version: VERSION,
  });
}

/** GET /api/health/live — the process answers (container liveness probe). */
export function getLiveness(_req, res) {
  return res.status(200).json({ success: true, data: { status: 'alive' } });
}

/** GET /api/health/ready — can serve traffic: 503 until MongoDB is connected (readiness probe). */
export function getReadiness(_req, res) {
  const ready = isDbConnected();
  return res.status(ready ? 200 : 503).json({ success: ready, data: { status: ready ? 'ready' : 'not_ready', database: getDbState() } });
}
