import assert from 'node:assert/strict';
import { beforeEach, describe, it } from 'node:test';
import { JobQueue, MemoryJobStore } from '../src/jobs/jobQueue.js';

// Phase 6 — persistent job queue rules, run against the in-memory store that implements the
// same contract as the MongoDB store (atomic claim, lease, unique keys). No database needed.
const T0 = new Date('2027-01-04T05:00:00Z');
const at = (ms) => new Date(T0.getTime() + ms);
let q;

beforeEach(() => {
  q = new JobQueue(new MemoryJobStore(), { retryBaseMs: 1000, defaultMaxAttempts: 3 });
});

describe('duplicate job prevention', () => {
  it('the same uniqueKey is stored once, however often it is enqueued', async () => {
    const a = await q.add('schedule.activate', { uniqueKey: 'sched:1:r1:2027-01-04:activate', runAt: T0 });
    const b = await q.add('schedule.activate', { uniqueKey: 'sched:1:r1:2027-01-04:activate', runAt: T0 });
    assert.equal(a.created, true);
    assert.equal(b.created, false);
    assert.equal(b.job._id, a.job._id);
    assert.deepEqual(await q.counts(), { queued: 1 });
  });

  it('a completed job is not run again when re-enqueued', async () => {
    await q.add('t', { uniqueKey: 'k', runAt: T0 });
    const job = await q.claim(T0, 'w1', 60_000);
    await q.complete(job, 'w1');
    assert.equal((await q.add('t', { uniqueKey: 'k', runAt: T0 })).created, false);
    assert.equal(await q.claim(at(1000), 'w1', 60_000), null);
  });

  it('two workers claiming at the same moment: only one gets the job', async () => {
    await q.add('t', { uniqueKey: 'k', runAt: T0 });
    const [a, b] = await Promise.all([q.claim(T0, 'w1', 60_000), q.claim(T0, 'w2', 60_000)]);
    assert.equal([a, b].filter(Boolean).length, 1);
  });

  it('a job is not claimed before its runAt', async () => {
    await q.add('t', { uniqueKey: 'k', runAt: at(5000) });
    assert.equal(await q.claim(T0, 'w1', 60_000), null);
    assert.ok(await q.claim(at(5000), 'w1', 60_000));
  });
});

describe('server restart recovery', () => {
  it('a job whose worker died is reclaimed after the lease expires, exactly once', async () => {
    await q.add('t', { uniqueKey: 'k', runAt: T0 });
    const first = await q.claim(T0, 'old-process', 60_000); // the process crashes now
    assert.equal(first.attempts, 1);
    assert.equal(await q.claim(at(30_000), 'new-process', 60_000), null, 'still leased');
    const again = await q.claim(at(61_000), 'new-process', 60_000);
    assert.ok(again, 'reclaimed after the lease ran out');
    assert.equal(again.attempts, 2);
    assert.equal(await q.complete(first, 'old-process'), false, 'the dead worker cannot finish it any more');
    assert.equal(await q.complete(again, 'new-process'), true);
    assert.deepEqual(await q.counts(), { completed: 1 });
  });
});

describe('retries', () => {
  it('a failure is retried with exponential backoff, then marked failed', async () => {
    await q.add('t', { uniqueKey: 'k', runAt: T0 });
    let job = await q.claim(T0, 'w', 60_000);
    assert.equal(await q.fail(job, 'w', new Error('gateway offline'), { now: T0 }), 'retry');
    assert.equal(await q.claim(at(500), 'w', 60_000), null, 'waits 1 s');
    job = await q.claim(at(1000), 'w', 60_000);
    assert.equal(job.attempts, 2);
    assert.equal(await q.fail(job, 'w', 'again', { now: at(1000) }), 'retry');
    assert.equal(await q.claim(at(2500), 'w', 60_000), null, 'waits 2 s');
    job = await q.claim(at(3000), 'w', 60_000);
    assert.equal(await q.fail(job, 'w', 'still failing', { now: at(3000) }), 'failed');
    const stored = await q.findByKey('k');
    assert.equal(stored.status, 'failed');
    assert.equal(stored.lastError, 'still failing');
  });

  it('a permanent error is not retried', async () => {
    await q.add('t', { uniqueKey: 'k', runAt: T0 });
    const job = await q.claim(T0, 'w', 60_000);
    assert.equal(await q.fail(job, 'w', 'not allowed', { retry: false, now: T0 }), 'failed');
  });
});

describe('cancellation', () => {
  it('cancels queued jobs of one schedule only', async () => {
    await q.add('a', { uniqueKey: 'k1', runAt: T0, ref: 'schedule:1' });
    await q.add('b', { uniqueKey: 'k2', runAt: T0, ref: 'schedule:1' });
    await q.add('c', { uniqueKey: 'k3', runAt: T0, ref: 'schedule:2' });
    assert.equal(await q.cancel({ ref: 'schedule:1' }), 2);
    const job = await q.claim(at(1), 'w', 60_000);
    assert.equal(job.uniqueKey, 'k3');
  });

  it('requires a uniqueKey', () => {
    assert.throws(() => q.add('t', { runAt: T0 }), /uniqueKey/);
  });
});
