/**
 * PERSISTENT OFFLINE QUEUE (file-backed, survives restarts and network outages).
 *
 *   jobs    — LED jobs waiting for (or retrying) their controller delivery
 *   outbox  — delivery reports waiting for the backend's acknowledgement (kept while offline)
 *   seen    — ids of jobs already handled recently (duplicate prevention, 7-day memory)
 *
 * Saved as JSON in <dataDir>/state.json, written atomically (temp file + rename).
 * Retry delay = min(base × 2^(attempt−1), max) + up to 20 % jitter.
 */
import fs from 'node:fs';
import path from 'node:path';

const SEEN_TTL_MS = 7 * 24 * 3600e3;

export function backoffDelay(attempt, { baseMs, maxMs }, random = Math.random) {
  const raw = Math.min(baseMs * 2 ** Math.max(0, attempt - 1), maxMs);
  return Math.round(raw + raw * 0.2 * random());
}

export class PersistentQueue {
  constructor({ dir, limit = 500, now = () => Date.now(), retry = { baseMs: 2000, maxMs: 60000 }, random = Math.random } = {}) {
    this.file = path.join(dir, 'state.json');
    this.dir = dir;
    this.limit = limit;
    this.now = now;
    this.retry = retry;
    this.random = random;
    this.state = { jobs: [], outbox: [], seen: {} };
    this.saveTimer = null;
  }

  load() {
    fs.mkdirSync(this.dir, { recursive: true });
    try {
      const s = JSON.parse(fs.readFileSync(this.file, 'utf8'));
      this.state = { jobs: Array.isArray(s.jobs) ? s.jobs : [], outbox: Array.isArray(s.outbox) ? s.outbox : [], seen: s.seen && typeof s.seen === 'object' ? s.seen : {} };
    } catch {
      // first start or unreadable file: start empty (the backend re-sends unfinished work)
    }
    this.prune();
    return this;
  }

  save() {
    const tmp = `${this.file}.${process.pid}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(this.state), { mode: 0o600 });
    fs.renameSync(tmp, this.file);
  }

  prune() {
    const cutoff = this.now() - SEEN_TTL_MS;
    for (const [k, t] of Object.entries(this.state.seen)) if (t < cutoff) delete this.state.seen[k];
  }

  // ------------------------------------------------------------ jobs

  /** @returns 'added' | 'duplicate' | 'full' */
  enqueue(job) {
    const key = job.logId;
    if (this.state.seen[key] || this.state.jobs.some((j) => j.logId === key)) return 'duplicate';
    if (this.state.jobs.length >= this.limit) return 'full';
    this.state.jobs.push({ ...job, attempts: 0, nextAt: this.now(), queuedAt: this.now(), lastError: '' });
    this.save();
    return 'added';
  }

  /** The next job due now (oldest first; emergency jobs first). */
  nextDue() {
    const t = this.now();
    const due = this.state.jobs.filter((j) => j.nextAt <= t && !j.inProgress);
    due.sort((a, b) => (b.message?.isEmergency === true) - (a.message?.isEmergency === true) || a.queuedAt - b.queuedAt);
    return due[0] || null;
  }

  begin(logId) {
    const j = this.state.jobs.find((x) => x.logId === logId);
    if (j) j.inProgress = true;
    return j;
  }

  /** Temporary failure: schedule a retry. Returns { retry: boolean, attempts, delayMs }. */
  failAttempt(logId, error, maxAttempts) {
    const j = this.state.jobs.find((x) => x.logId === logId);
    if (!j) return { retry: false, attempts: 0 };
    j.attempts += 1;
    j.inProgress = false;
    j.lastError = String(error).slice(0, 300);
    if (j.attempts >= maxAttempts) {
      this.finish(logId);
      return { retry: false, attempts: j.attempts };
    }
    const delayMs = backoffDelay(j.attempts, this.retry, this.random);
    j.nextAt = this.now() + delayMs;
    this.save();
    return { retry: true, attempts: j.attempts, delayMs };
  }

  finish(logId) {
    this.state.jobs = this.state.jobs.filter((x) => x.logId !== logId);
    this.state.seen[logId] = this.now();
    this.save();
  }

  /** After a crash, jobs marked in progress are retried. */
  resetInProgress() {
    for (const j of this.state.jobs) j.inProgress = false;
  }

  get depth() {
    return this.state.jobs.length;
  }

  // ------------------------------------------------------------ outbox (delivery reports)

  addReport(report) {
    this.state.outbox.push({ ...report, id: `${report.logId}:${report.state}`, createdAt: this.now() });
    // never keep more than 2000 reports; drop the oldest
    if (this.state.outbox.length > 2000) this.state.outbox.splice(0, this.state.outbox.length - 2000);
    this.save();
  }

  reports() {
    return [...this.state.outbox];
  }

  removeReport(id) {
    this.state.outbox = this.state.outbox.filter((r) => r.id !== id);
    this.save();
  }

  get outboxDepth() {
    return this.state.outbox.length;
  }
}
