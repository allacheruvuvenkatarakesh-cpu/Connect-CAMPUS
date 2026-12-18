import http from 'node:http';
import { createApp } from './app.js';
import { connectWithRetry, disconnectDb } from './config/db.js';
import { assertValidEnv, env } from './config/env.js';
import { startScheduleWorker, stopScheduleWorker } from './jobs/scheduleWorker.js';
import { startAnnouncementExpiryJob, stopAnnouncementExpiryJob } from './services/expiryJob.js';
import { closeSocket } from './socket/index.js';
import { initRealtime } from './socket/realtime.js';

assertValidEnv();

// Phase 11: mongodb+srv:// relies on DNS SRV records; driver 6.x does not restrict where they point
// (GHSA-qmhq-mh7j-xr7c, fixed only in driver 7.8 / Mongoose 9). See docs/SECURITY_AUDIT.md.
if (env.isProduction && /^mongodb\+srv:\/\//i.test(env.mongodbUri)) {
  console.warn('[security] MONGODB_URI uses mongodb+srv://. Prefer the standard mongodb:// connection string (Atlas: Connect → Drivers → "standard connection string") until the Mongoose 9 upgrade.');
}

const app = createApp();
const server = http.createServer(app);
initRealtime(server); // Socket.IO: users ("/"), display pages ("/display"), gateways ("/gateway")

server.listen(env.port, () => {
  console.log(`[api] Smart Campus LED API listening on http://localhost:${env.port} (${env.nodeEnv})`);
  console.log(`[api] Health check: http://localhost:${env.port}/api/health`);
});

// Start the HTTP server first so /api/health can report "degraded" while MongoDB is down.
connectWithRetry().catch((err) => console.error('[db] Fatal:', err));
startAnnouncementExpiryJob(); // skips ticks while MongoDB is disconnected
startScheduleWorker(); // Phase 6: persistent job queue (schedules, emergency expiry, re-delivery)

let shuttingDown = false;
async function shutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`[api] ${signal} received, shutting down gracefully...`);
  stopAnnouncementExpiryJob();
  stopScheduleWorker();
  await closeSocket().catch(() => {});
  server.close(async () => {
    await disconnectDb().catch(() => {});
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 10000).unref();
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('unhandledRejection', (reason) => console.error('[api] Unhandled rejection:', reason));
// Phase 11: an uncaught exception leaves the process in an unknown state — log it and exit so the
// process manager (Docker restart policy, Render, systemd) starts a clean instance.
process.on('uncaughtException', (err) => {
  console.error('[api] Uncaught exception, exiting:', err);
  shutdown('uncaughtException');
  setTimeout(() => process.exit(1), 3000).unref();
});
