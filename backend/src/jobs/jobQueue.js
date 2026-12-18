import { Job } from '../models/Job.js';
import { retryDelayMs } from '../services/schedulePolicy.js';

/**
 * PERSISTENT JOB QUEUE.
 *
 * The queue logic is written against a small STORE interface so the exact same code runs on:
 *   - MongoJobStore  (production; jobs in the "jobs" collection, survive restarts)
 *   - MemoryJobStore (unit tests of the queue rules, no database needed)
 *
 * Guarantees:
 *   add()      is idempotent per uniqueKey (unique index): enqueueing twice stores ONE job
 *   claim()    is atomic: one job is handed to one worker; a crashed worker's job is reclaimed
 *              when its lease runs out (restart recovery)
 *   complete() / fail() only succeed for the worker that holds the lease
 *   fail()     retries with exponential backoff until maxAttempts, then marks the job failed
 */

const DUPLICATE = 11000;

export class MongoJobStore {
  async insertUnique(doc) {
    try {
      const res = await Job.updateOne({ uniqueKey: doc.uniqueKey }, { $setOnInsert: doc }, { upsert: true });
      const job = await Job.findOne({ uniqueKey: doc.uniqueKey }).lean();
      return { job, created: Boolean(res.upsertedCount) };
    } catch (err) {
      // Two inserts raced on the unique index: the other one won, which is exactly what we want.
      if (err?.code === DUPLICATE) return { job: await Job.findOne({ uniqueKey: doc.uniqueKey }).lean(), created: false };
      throw err;
    }
  }

  async claimNext(now, workerId, leaseMs, types) {
    const typeFilter = types?.length ? { type: { $in: types } } : {};
    return Job.findOneAndUpdate(
      {
        ...typeFilter,
        $or: [
          { status: 'queued', runAt: { $lte: now } },
          // a worker died while running this job: its lease ran out → run it again
          { status: 'running', lockedUntil: { $lt: now } },
        ],
      },
      { $set: { status: 'running', lockedBy: workerId, lockedUntil: new Date(now.getTime() + leaseMs), startedAt: now }, $inc: { attempts: 1 } },
      { sort: { runAt: 1, _id: 1 }, new: true, lean: true },
    );
  }

  async finish(id, workerId, set) {
    const res = await Job.updateOne({ _id: id, status: 'running', lockedBy: workerId }, { $set: { ...set, lockedBy: null, lockedUntil: null } });
    return res.modifiedCount === 1;
  }

  async cancelQueued(filter) {
    const res = await Job.updateMany({ ...filter, status: 'queued' }, { $set: { status: 'cancelled', finishedAt: new Date() } });
    return res.modifiedCount;
  }

  async findByKey(uniqueKey) {
    return Job.findOne({ uniqueKey }).lean();
  }

  async counts() {
    const rows = await Job.aggregate([{ $group: { _id: '$status', n: { $sum: 1 } } }]);
    return Object.fromEntries(rows.map((r) => [r._id, r.n]));
  }
}

/** In-memory store with the same semantics (used by tests/jobQueue.test.js). */
export class MemoryJobStore {
  constructor() {
    this.jobs = [];
    this.seq = 0;
  }

  async insertUnique(doc) {
    const existing = this.jobs.find((j) => j.uniqueKey === doc.uniqueKey);
    if (existing) return { job: { ...existing }, created: false };
    const job = { _id: `job${(this.seq += 1)}`, attempts: 0, status: 'queued', lockedBy: null, lockedUntil: null, ...doc };
    this.jobs.push(job);
    return { job: { ...job }, created: true };
  }

  async claimNext(now, workerId, leaseMs, types) {
    const due = this.jobs
      .filter((j) => (!types?.length || types.includes(j.type)) && ((j.status === 'queued' && j.runAt <= now) || (j.status === 'running' && j.lockedUntil < now)))
      .sort((a, b) => a.runAt - b.runAt);
    const job = due[0];
    if (!job) return null;
    Object.assign(job, { status: 'running', lockedBy: workerId, lockedUntil: new Date(now.getTime() + leaseMs), startedAt: now, attempts: job.attempts + 1 });
    return { ...job };
  }

  async finish(id, workerId, set) {
    const job = this.jobs.find((j) => j._id === id && j.status === 'running' && j.lockedBy === workerId);
    if (!job) return false;
    Object.assign(job, set, { lockedBy: null, lockedUntil: null });
    return true;
  }

  async cancelQueued(filter) {
    let n = 0;
    for (const j of this.jobs) {
      if (j.status !== 'queued') continue;
      if (Object.entries(filter).every(([k, v]) => j[k] === v)) {
        j.status = 'cancelled';
        n += 1;
      }
    }
    return n;
  }

  async findByKey(uniqueKey) {
    const j = this.jobs.find((x) => x.uniqueKey === uniqueKey);
    return j ? { ...j } : null;
  }

  async counts() {
    return this.jobs.reduce((acc, j) => ({ ...acc, [j.status]: (acc[j.status] || 0) + 1 }), {});
  }
}

export class JobQueue {
  constructor(store, { retryBaseMs = 15000, defaultMaxAttempts = 5 } = {}) {
    this.store = store;
    this.retryBaseMs = retryBaseMs;
    this.defaultMaxAttempts = defaultMaxAttempts;
  }

  /** Enqueue once per uniqueKey. Returns { job, created }. */
  add(type, { uniqueKey, payload = {}, runAt = new Date(), maxAttempts, ref = null }) {
    if (!uniqueKey) throw new Error('uniqueKey is required (it is what prevents duplicate jobs)');
    return this.store.insertUnique({
      type,
      uniqueKey,
      payload,
      runAt: new Date(runAt),
      maxAttempts: maxAttempts || this.defaultMaxAttempts,
      ref,
      status: 'queued',
      attempts: 0,
      lastError: '',
    });
  }

  claim(now, workerId, leaseMs, types) {
    return this.store.claimNext(now, workerId, leaseMs, types);
  }

  complete(job, workerId, result = null, now = new Date()) {
    return this.store.finish(job._id, workerId, { status: 'completed', result, finishedAt: now });
  }

  /** Retry with backoff, or give up after maxAttempts. Returns 'retry' | 'failed' | 'lost'. */
  async fail(job, workerId, error, { retry = true, now = new Date() } = {}) {
    const message = String(error?.message || error).slice(0, 1000);
    if (retry && job.attempts < job.maxAttempts) {
      const ok = await this.store.finish(job._id, workerId, {
        status: 'queued',
        runAt: new Date(now.getTime() + retryDelayMs(job.attempts, this.retryBaseMs)),
        lastError: message,
      });
      return ok ? 'retry' : 'lost';
    }
    const ok = await this.store.finish(job._id, workerId, { status: 'failed', lastError: message, finishedAt: now });
    return ok ? 'failed' : 'lost';
  }

  cancel(filter) {
    return this.store.cancelQueued(filter);
  }

  findByKey(uniqueKey) {
    return this.store.findByKey(uniqueKey);
  }

  counts() {
    return this.store.counts();
  }
}
