import os from 'node:os';
import mongoose from 'mongoose';
import { env } from '../config/env.js';
import { getDbState } from '../config/db.js';
import { isScheduleWorkerRunning, queue } from '../jobs/scheduleWorker.js';
import { Gateway, Job, Notification, PublishingLog, PushDevice, Screen } from '../models/index.js';
import { appVersion } from '../controllers/health.controller.js';
import { toGatewayDTO } from './gatewayService.js';
import { pushConfig } from './pushService.js';

/**
 * Phase 11: one place an administrator (or an uptime monitor with an admin token) can see whether
 * the platform is healthy: database, background jobs, push delivery, LED gateways and deliveries.
 * `alerts` lists the problems that need attention; empty means healthy.
 */
export async function systemStatus(now = new Date()) {
  const since = new Date(now.getTime() - 24 * 3600e3);
  const dbUp = getDbState() === 'connected';
  const out = {
    version: appVersion(),
    environment: env.nodeEnv,
    time: now.toISOString(),
    process: { uptimeSeconds: Math.round(process.uptime()), rssMb: Math.round(process.memoryUsage().rss / 1048576), node: process.version, load1: os.loadavg()[0] },
    database: { state: getDbState(), name: dbUp ? mongoose.connection.name : null },
    scheduler: { running: isScheduleWorkerRunning() },
    alerts: [],
  };
  if (!dbUp) {
    out.alerts.push({ level: 'critical', code: 'DB_DOWN', message: 'MongoDB is not connected' });
    return out;
  }
  const [jobs, stuck, failedJobs, pushRows, devices, gateways, deliveries, screens] = await Promise.all([
    queue.counts(),
    Job.countDocuments({ status: 'queued', runAt: { $lt: new Date(now.getTime() - 10 * 60e3) } }),
    Job.find({ status: 'failed', finishedAt: { $gte: since } }).select('type uniqueKey lastError finishedAt').sort({ finishedAt: -1 }).limit(10).lean(),
    Notification.aggregate([{ $match: { createdAt: { $gte: since }, 'push.status': { $ne: null } } }, { $group: { _id: '$push.status', n: { $sum: 1 } } }]),
    PushDevice.countDocuments({ isActive: true }),
    Gateway.find({ isDeleted: { $ne: true }, isActive: true }).lean(),
    PublishingLog.aggregate([{ $match: { createdAt: { $gte: since } } }, { $group: { _id: { state: '$state', simulated: '$isSimulated' }, n: { $sum: 1 } } }]),
    Screen.countDocuments({ isActive: true }),
  ]);
  const push = Object.fromEntries(pushRows.map((r) => [r._id, r.n]));
  const gw = gateways.map(toGatewayDTO);
  const del = { real: {}, simulated: {} };
  for (const r of deliveries) del[r._id.simulated ? 'simulated' : 'real'][r._id.state] = r.n;

  out.jobs = { ...jobs, overdueQueued: stuck, failedLast24h: failedJobs };
  out.push = { ...pushConfig(), last24h: push, activeDevices: devices };
  out.gateways = gw.map((g) => ({ _id: g._id, name: g.name, simulated: g.isSimulated, connected: g.connected, status: g.status, lastHeartbeatAt: g.lastHeartbeatAt }));
  out.deliveries = { last24h: del, screens };

  if (!out.scheduler.running && !env.isTest) out.alerts.push({ level: 'critical', code: 'SCHEDULER_STOPPED', message: 'Background worker is not running: schedules, emergency expiry and push notifications are not processed' });
  if (stuck > 0) out.alerts.push({ level: 'warning', code: 'JOBS_OVERDUE', message: `${stuck} background job(s) waiting more than 10 minutes` });
  if (failedJobs.length) out.alerts.push({ level: 'warning', code: 'JOBS_FAILED', message: `${failedJobs.length} background job(s) failed in the last 24 h` });
  const pushFailed = (push.failed || 0) + (push.partial || 0);
  const pushSent = push.sent || 0;
  if (pushFailed > 0 && pushFailed >= pushSent * 0.1) out.alerts.push({ level: 'warning', code: 'PUSH_FAILURES', message: `${pushFailed} push notification(s) failed or partly failed in the last 24 h` });
  if (!out.push.enabled) out.alerts.push({ level: 'info', code: 'PUSH_DISABLED', message: 'Push notifications are not configured (in-app notifications still work)' });
  for (const g of out.gateways.filter((x) => !x.simulated && !x.connected)) out.alerts.push({ level: 'warning', code: 'GATEWAY_OFFLINE', message: `Gateway "${g.name}" is offline` });
  if (del.real.failed) out.alerts.push({ level: 'warning', code: 'LED_DELIVERY_FAILED', message: `${del.real.failed} physical LED deliveries failed in the last 24 h` });
  return out;
}
