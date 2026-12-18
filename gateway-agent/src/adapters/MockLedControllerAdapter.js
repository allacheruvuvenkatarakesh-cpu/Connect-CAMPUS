/**
 * MOCK LED CONTROLLER — a SIMULATED scrolling LED board. It never touches hardware or the network.
 * It keeps the "current program" in memory so the local simulator preview can draw it, and can
 * imitate failures to exercise retries and recovery:
 *   mode ok      accepts every message
 *   mode offline controller unreachable (temporary error → retried with backoff)
 *   mode reject  controller refuses the message (permanent error → failed, not retried)
 *   mode slow    accepts after a delay
 *   mode flaky   first attempt of each job fails temporarily, the retry succeeds
 * It never reports display confirmation: a mock cannot know what a physical panel shows.
 */
import { ControllerAdapter } from './ControllerAdapter.js';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export class MockLedControllerAdapter extends ControllerAdapter {
  static id = 'mock';
  static label = 'Mock LED controller (SIMULATED — no hardware)';
  static simulated = true;

  constructor(opts = {}) {
    super(opts);
    this.mode = this.settings.mode || opts.mode || 'ok';
    this.widthPx = Number(this.settings.widthPx) || 96;
    this.heightPx = Number(this.settings.heightPx) || 16;
    this.colorMode = this.settings.colorMode || 'single_color';
    this.slowMs = Number(this.settings.slowMs) || 1500;
    this.current = null;
    this.history = [];
    this.attemptsByJob = new Map();
    this.connected = false;
  }

  capabilities() {
    const colors = this.colorMode === 'single_color' ? ['red'] : this.colorMode === 'dual_color' ? ['red', 'green', 'yellow'] : [];
    return { text: true, scrolling: true, image: false, video: false, maxTextLength: 500, colors, displayConfirmation: false, simulated: true };
  }

  async connect() {
    if (this.mode === 'offline') return { ok: false, detail: 'MOCK: controller unreachable (simulated)' };
    this.connected = true;
    return { ok: true, detail: 'MOCK controller ready (simulated)' };
  }

  async healthCheck() {
    if (this.mode === 'offline') return { reachable: false, detail: 'MOCK: controller unreachable (simulated)' };
    return { reachable: true, detail: `MOCK ${this.widthPx}×${this.heightPx} ${this.colorMode.replace('_', ' ')} board (simulated)` };
  }

  async send(message, meta = {}) {
    const n = (this.attemptsByJob.get(meta.jobId) || 0) + 1;
    this.attemptsByJob.set(meta.jobId, n);
    if (this.mode === 'offline') return { accepted: false, retryable: true, code: 'CONTROLLER_UNREACHABLE', detail: 'MOCK: controller unreachable (simulated)' };
    if (this.mode === 'reject') return { accepted: false, retryable: false, code: 'CONTROLLER_REJECTED', detail: 'MOCK: controller rejected the program (simulated)' };
    if (this.mode === 'flaky' && n === 1) throw Object.assign(new Error('MOCK: connection reset (simulated)'), { code: 'CONTROLLER_UNREACHABLE', retryable: true });
    if (this.mode === 'slow') await sleep(this.slowMs);
    this.current = { ...message, jobId: meta.jobId, at: new Date().toISOString() };
    this.history.unshift(this.current);
    this.history.length = Math.min(this.history.length, 20);
    return { accepted: true, displayConfirmed: false, detail: `MOCK controller stored the program (simulated, ${message.text.length} chars)` };
  }

  async clear() {
    this.current = null;
    return { ok: true, detail: 'MOCK: program cleared (simulated)' };
  }

  async close() {
    this.connected = false;
  }

  /** For the local simulator preview only. */
  snapshot() {
    return { widthPx: this.widthPx, heightPx: this.heightPx, colorMode: this.colorMode, mode: this.mode, current: this.current, history: this.history.slice(0, 5) };
  }
}
