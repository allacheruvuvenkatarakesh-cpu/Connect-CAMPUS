import crypto from 'node:crypto';
import os from 'node:os';
import { isDbConnected } from '../config/db.js';
import { env } from '../config/env.js';
import { JobQueue, MongoJobStore } from './jobQueue.js';

/**
 * SCHEDULE WORKER — runs inside the API process (no browser timers are involved).
 *
 * Every SCHEDULER_POLL_MS it claims due jobs from the persistent queue and runs their handler.
 * Every SCHEDULER_PLAN_INTERVAL_MS (and once at start-up) it asks the planners to make sure every
 * live schedule / emergency alert has its next jobs queued — this is how work missed while the
 * server was down is recovered.
 *
 * Handlers are registered by the services:
 *   handler(payload, { job, now }) → result object (stored on the job)
 *   throw an error            → retried with exponential backoff (up to maxAttempts)
 *   throw err with err.retry = false → failed immediately (permanent problem)
 */

export const queue = new JobQueue(new MongoJobStore(), { retryBaseMs: env.jobRetryBaseMs, defaultMaxAttempts: env.jobMaxAttempts });

const handlers = new Map();
const planners = [];
const workerId = `${os.hostname()}:${process.pid}:${crypto.randomBytes(3).toString('hex')}`;
let pollTimer = null;
let planTimer = null;
let ticking = false;

export function registerJobHandler(type, handler) {
  handlers.set(type, handler);
}

export function registerPlanner(fn) {
  planners.push(fn);
}

export function isScheduleWorkerRunning() {
  return Boolean(pollTimer);
}

export function getWorkerId() {
  return workerId;
}

/** Run every planner once (also used by tests and on start-up). */
export async function planAll(now = new Date()) {
  const results = [];
  for (const plan of planners) {
    try {
      results.push(await plan(now));
    } catch (err) {
      console.error('[scheduler] planner failed:', err.message);
    }
  }
  return results;
}

/** Run ONE job. Returns { job, outcome } or null when nothing is due. */
export async function runOne(now = new Date(), { id = workerId, leaseMs = env.schedulerLeaseMs } = {}) {
  if (!handlers.size) return null;
  // Only claim job types this process knows how to run.
  const job = await queue.claim(now, id, leaseMs, [...handlers.keys()]);
  if (!job) return null;
  const handler = handlers.get(job.type);
  if (job.attempts > job.maxAttempts) {
    // The job keeps crashing its worker (lease expired repeatedly): stop retrying.
    await queue.fail(job, id, `Gave up after ${job.maxAttempts} attempts`, { retry: false, now });
    return { job, outcome: 'failed' };
  }
  try {
    const result = await handler(job.payload, { job, now });
    await queue.complete(job, id, result ?? null, new Date());
    return { job, outcome: 'completed', result };
  } catch (err) {
    const outcome = await queue.fail(job, id, err, { retry: err?.retry !== false, now: new Date() });
    if (outcome === 'failed') console.error(`[scheduler] job ${job.type} ${job.uniqueKey} failed permanently: ${err.message}`);
    return { job, outcome, error: err.message };
  }
}

/** Run every job that is due at `now` (bounded). Tests call this with a chosen clock. */
export async function runDue(now = new Date(), { max = 100, ...opts } = {}) {
  const done = [];
  for (let i = 0; i < max; i += 1) {
    const r = await runOne(now, opts);
    if (!r) break;
    done.push(r);
  }
  return done;
}

export function startScheduleWorker() {
  if (pollTimer || !env.schedulerEnabled) return;
  const tick = async () => {
    if (ticking || !isDbConnected()) return;
    ticking = true;
    try {
      await runDue(new Date());
    } catch (err) {
      console.error('[scheduler] tick failed:', err.message);
    } finally {
      ticking = false;
    }
  };
  const plan = async () => {
    if (!isDbConnected()) return;
    await planAll(new Date());
  };
  pollTimer = setInterval(tick, env.schedulerPollMs);
  planTimer = setInterval(plan, env.schedulerPlanIntervalMs);
  pollTimer.unref();
  planTimer.unref();
  // First planning pass as soon as the database is reachable (start-up recovery).
  const boot = setInterval(async () => {
    if (!isDbConnected()) return;
    clearInterval(boot);
    await plan();
    await tick();
    console.log(`[scheduler] worker ${workerId} started (poll ${env.schedulerPollMs} ms)`);
  }, 1000);
  boot.unref();
}

export function stopScheduleWorker() {
  if (pollTimer) clearInterval(pollTimer);
  if (planTimer) clearInterval(planTimer);
  pollTimer = null;
  planTimer = null;
}
