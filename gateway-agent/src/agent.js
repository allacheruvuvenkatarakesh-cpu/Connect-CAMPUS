/**
 * GATEWAY AGENT — runs on a PC / Raspberry Pi on the college LAN.
 *
 *   Backend (Socket.IO "/gateway", outbound connection, gateway id + API key)
 *     → "gateway:publish" job → validate → format → persistent queue → ack { received }
 *     → controller adapter (from controllers.json) → result
 *     → "gateway:delivery" report (kept in an outbox until the backend acknowledges it)
 *
 * Status rules (the backend enforces them too):
 *   received                 the agent queued the job (ack to the backend)
 *   accepted_by_controller   the ADAPTER says the controller accepted it (simulated: marked so)
 *   display_confirmed        ONLY if the adapter can confirm display and the controller did
 *   failed                   permanent error, or temporary errors beyond GATEWAY_MAX_ATTEMPTS
 * Jobs for screens without a configured adapter are refused with NO_ADAPTER — the agent never
 * invents a way to reach an unknown controller.
 */
import os from 'node:os';
import { io as defaultIo } from 'socket.io-client';
import { adapterInfo, createAdapters } from './adapters/registry.js';
import { formatMessage, validateJob } from './formatter.js';
import { PersistentQueue } from './queue.js';

export const AGENT_VERSION = '0.9.0';

/** Delivery reports that the backend refused for a reason that will not change: drop them. */
const FINAL_REJECTIONS = ['NOT_FOUND', 'SIMULATED_CANNOT_CONFIRM', 'CONFIRMATION_NOT_SUPPORTED', 'CONFIRMATION_NOT_EVIDENCED', 'STATE_NOT_REPORTABLE', 'BAD_REQUEST', 'VALIDATION_ERROR'];

export class GatewayAgent {
  constructor({ config, controllers, logger, io = defaultIo, now = () => Date.now(), random = Math.random, tickMs = 250 }) {
    this.config = config;
    this.controllers = controllers;
    this.logger = logger;
    this.io = io;
    this.now = now;
    this.tickMs = tickMs;
    this.queue = new PersistentQueue({ dir: config.dataDir, limit: config.queueLimit, now, retry: { baseMs: config.retryBaseMs, maxMs: config.retryMaxMs }, random });
    this.adapters = createAdapters(controllers, { secrets: config.controllerSecrets, logger, mockMode: config.mockMode });
    this.socket = null;
    this.timers = [];
    this.busy = false;
    this.flushing = false;
    this.lastError = '';
    this.authFailed = false;
    this.events = []; // recent events for the preview page
  }

  // ------------------------------------------------------------------ lifecycle

  async start() {
    this.queue.load();
    this.queue.resetInProgress();
    for (const [screenId, a] of this.adapters) {
      const r = await a.connect().catch((e) => ({ ok: false, detail: e.message }));
      this.logger.info(`Adapter ${a.constructor.id} for screen ${screenId}: ${r.ok ? 'ready' : 'not ready'}`, { detail: r.detail, simulated: a.constructor.simulated });
    }
    this.connect();
    this.timers.push(setInterval(() => this.tick(), this.tickMs));
    this.timers.push(setInterval(() => this.heartbeat(), this.config.heartbeatMs));
    return this;
  }

  async stop() {
    for (const t of this.timers) clearInterval(t);
    this.timers = [];
    if (this.socket) {
      this.socket.removeAllListeners();
      this.socket.disconnect();
    }
    for (const a of this.adapters.values()) await a.close().catch(() => {});
    this.queue.save();
  }

  get connected() {
    return Boolean(this.socket?.connected);
  }

  note(type, text, extra = {}) {
    this.events.unshift({ at: new Date(this.now()).toISOString(), type, text, ...extra });
    this.events.length = Math.min(this.events.length, 50);
  }

  connect() {
    const socket = this.io(`${this.config.serverUrl}/gateway`, {
      auth: { gatewayId: this.config.gatewayId, apiKey: this.config.apiKey },
      transports: ['websocket'],
      reconnection: true,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 30000,
      ...(this.config.ca ? { ca: this.config.ca } : {}),
      rejectUnauthorized: true, // TLS certificates are always verified
    });
    this.socket = socket;

    socket.on('connect', () => {
      this.authFailed = false;
      this.logger.info('Connected to the CampusConnect backend');
      this.note('connection', 'Connected to backend');
      this.heartbeat();
      this.flushOutbox();
    });
    socket.on('disconnect', (reason) => {
      this.logger.warn('Disconnected from the backend; jobs and reports are kept and sent after reconnecting', { reason });
      this.note('connection', `Disconnected (${reason})`);
    });
    socket.on('connect_error', (err) => {
      const auth = err?.data?.code === 'GATEWAY_AUTH_FAILED' || /authentication/i.test(err?.message || '');
      this.lastError = auth ? 'Gateway authentication failed — check GATEWAY_ID and GATEWAY_API_KEY' : `Cannot reach backend: ${err?.message || 'error'}`;
      if (auth && !this.authFailed) this.logger.error(this.lastError);
      else if (!auth) this.logger.warn(this.lastError);
      this.authFailed = auth;
      // Socket.IO does not retry after a refused handshake: retry slowly ourselves.
      if (!socket.active) setTimeout(() => this.socket === socket && socket.connect(), auth ? 60000 : 5000).unref?.();
    });

    socket.on('gateway:publish', (payload, ack) => this.onPublish(payload, ack));
    socket.on('gateway:clear', (payload) => this.onClear(payload));
    socket.on('gateway:test', (payload, ack) => this.onTest(payload, ack));
  }

  // ------------------------------------------------------------------ incoming jobs

  onPublish(payload, ack) {
    const reply = (r) => typeof ack === 'function' && ack(r);
    const v = validateJob(payload);
    if (!v.ok) {
      this.logger.warn('Refused an invalid job', { code: v.code, message: v.message });
      return reply({ received: false, code: v.code, message: v.message });
    }
    const screenId = String(payload.screen.id);
    const adapter = this.adapters.get(screenId);
    if (!adapter) {
      const message = `No controller adapter is configured on this gateway for screen ${payload.screen.code || screenId}. Physical delivery is not possible until a documented adapter is installed.`;
      this.note('job', message, { logId: payload.logId, code: 'NO_ADAPTER' });
      return reply({ received: false, code: 'NO_ADAPTER', message });
    }
    const caps = adapter.capabilities();
    const f = formatMessage(payload.content, caps);
    if (!f.ok) {
      this.note('job', f.message, { logId: payload.logId, code: f.code });
      return reply({ received: false, code: f.code, message: f.message });
    }
    const info = { adapter: adapter.constructor.id, simulated: caps.simulated === true };
    const result = this.queue.enqueue({ logId: String(payload.logId), attemptId: payload.attemptId, screenId, message: f.message, warnings: f.warnings, ...info });
    if (result === 'full') return reply({ received: false, code: 'QUEUE_FULL', message: 'The gateway queue is full; try again later' });
    if (result === 'duplicate') {
      this.logger.info('Duplicate job ignored (already queued or delivered)', { logId: payload.logId });
      return reply({ received: true, duplicate: true, ...info });
    }
    this.logger.info('Job queued', { logId: payload.logId, screenId, ...info, warnings: f.warnings });
    this.note('job', `Queued: ${f.message.text.slice(0, 60)}`, { logId: payload.logId, ...info });
    reply({ received: true, ...info, warnings: f.warnings });
    setImmediate(() => this.tick());
    return undefined;
  }

  async onClear(payload = {}) {
    const adapter = this.adapters.get(String(payload.screenId || ''));
    if (!adapter) return;
    const r = await adapter.clear({ contentId: payload.contentId }).catch((e) => ({ ok: false, detail: e.message }));
    this.logger.info('Clear request', { screenId: payload.screenId, ok: r.ok, detail: r.detail });
  }

  async onTest(payload = {}, ack) {
    const wanted = Array.isArray(payload.screenIds) && payload.screenIds.length ? payload.screenIds.map(String) : [...this.adapters.keys()];
    const screens = [];
    for (const screenId of wanted) {
      const a = this.adapters.get(screenId);
      if (!a) {
        screens.push({ screenId, adapter: '', simulated: false, reachable: null, detail: 'No adapter configured for this screen on the gateway' });
        continue;
      }
      const h = await Promise.race([a.healthCheck(), new Promise((r) => setTimeout(() => r({ reachable: null, detail: 'Health check timed out' }), 3000))]).catch((e) => ({ reachable: false, detail: e.message }));
      screens.push({ screenId, adapter: a.constructor.id, simulated: a.constructor.simulated, reachable: h.reachable, detail: h.detail });
    }
    const adapters = [...new Set([...this.adapters.values()].map((a) => a.constructor))].map((C) => ({ id: C.id, label: C.label, simulated: C.simulated }));
    if (typeof ack === 'function') ack({ ok: true, agentVersion: AGENT_VERSION, adapters, screens, detail: adapters.length && adapters.every((a) => a.simulated) ? 'Gateway answered; only SIMULATED controller adapters are active' : 'Gateway answered' });
  }

  // ------------------------------------------------------------------ processing

  async tick() {
    if (this.busy) return;
    const job = this.queue.nextDue();
    if (!job) {
      if (this.connected && this.queue.outboxDepth) this.flushOutbox();
      return;
    }
    this.busy = true;
    try {
      await this.process(job);
    } finally {
      this.busy = false;
    }
  }

  async process(job) {
    const adapter = this.adapters.get(job.screenId);
    this.queue.begin(job.logId);
    if (!adapter) {
      this.queue.finish(job.logId);
      return this.report({ logId: job.logId, state: 'failed', code: 'NO_ADAPTER', detail: 'The adapter for this screen was removed from the gateway configuration', simulated: job.simulated, adapter: job.adapter });
    }
    let r;
    try {
      r = await adapter.send(job.message, { jobId: job.logId, attemptId: job.attemptId });
    } catch (err) {
      r = { accepted: false, retryable: err.retryable !== false, code: err.code || 'ADAPTER_ERROR', detail: err.message };
    }
    const caps = adapter.capabilities();
    const simulated = caps.simulated === true;
    if (r.accepted) {
      this.queue.finish(job.logId);
      const warn = job.warnings?.length ? ` — ${job.warnings.join('; ')}` : '';
      this.logger.info('Controller accepted the job', { logId: job.logId, simulated });
      this.note('delivery', `Accepted${simulated ? ' (SIMULATED)' : ''}: ${job.message.text.slice(0, 60)}`, { logId: job.logId });
      await this.report({ logId: job.logId, state: 'accepted_by_controller', detail: `${r.detail || 'Controller accepted'}${warn}`.slice(0, 280), simulated, adapter: adapter.constructor.id });
      // Display confirmation ONLY from a real controller that can really confirm it.
      if (r.displayConfirmed === true && caps.displayConfirmation === true && !simulated) {
        await this.report({ logId: job.logId, state: 'display_confirmed', detail: 'Controller confirmed the content is displayed', simulated: false, adapter: adapter.constructor.id, displayConfirmedByController: true });
      }
      return undefined;
    }
    if (r.retryable) {
      const f = this.queue.failAttempt(job.logId, r.detail || r.code, this.config.maxAttempts);
      this.lastError = `${r.code || 'ERROR'}: ${r.detail || ''}`.slice(0, 300);
      if (f.retry) {
        this.logger.warn('Temporary controller error; will retry', { logId: job.logId, attempt: f.attempts, inMs: f.delayMs, code: r.code });
        this.note('retry', `Attempt ${f.attempts} failed (${r.code}); retry in ${f.delayMs < 1000 ? `${f.delayMs} ms` : `${Math.round(f.delayMs / 1000)} s`}`, { logId: job.logId });
        return undefined;
      }
      this.logger.error('Giving up after the maximum number of attempts', { logId: job.logId, attempts: f.attempts, code: r.code });
      return this.report({ logId: job.logId, state: 'failed', code: r.code || 'CONTROLLER_UNREACHABLE', detail: `${r.detail || 'Controller not reachable'} (after ${f.attempts} attempts)`.slice(0, 280), simulated, adapter: adapter.constructor.id });
    }
    this.queue.finish(job.logId);
    this.lastError = `${r.code || 'REJECTED'}: ${r.detail || ''}`.slice(0, 300);
    this.logger.error('Controller refused the job', { logId: job.logId, code: r.code });
    return this.report({ logId: job.logId, state: 'failed', code: r.code || 'CONTROLLER_REJECTED', detail: (r.detail || 'Controller refused the content').slice(0, 280), simulated, adapter: adapter.constructor.id });
  }

  // ------------------------------------------------------------------ reports (outbox)

  async report(r) {
    this.queue.addReport(r);
    await this.flushOutbox();
  }

  async flushOutbox() {
    if (this.flushing || !this.connected) return;
    this.flushing = true;
    try {
      for (const r of this.queue.reports()) {
        if (!this.connected) break;
        const { id, createdAt, ...payload } = r;
        let res;
        try {
          res = await this.socket.timeout(this.config.ackTimeoutMs).emitWithAck('gateway:delivery', payload);
        } catch {
          break; // no answer: keep it for the next flush
        }
        if (res?.ok || FINAL_REJECTIONS.includes(res?.code)) {
          if (!res?.ok) this.logger.warn('Backend refused a delivery report', { logId: r.logId, state: r.state, code: res?.code, message: res?.message });
          this.queue.removeReport(id);
        } else break;
      }
    } finally {
      this.flushing = false;
    }
  }

  // ------------------------------------------------------------------ heartbeat

  async heartbeat() {
    if (!this.connected) return;
    const screens = [];
    for (const [screenId, a] of this.adapters) {
      const h = await a.healthCheck().catch((e) => ({ reachable: false, detail: e.message }));
      screens.push({ screenId, reachable: typeof h.reachable === 'boolean' ? h.reachable : null, adapter: a.constructor.id, simulated: a.constructor.simulated, detail: String(h.detail || '').slice(0, 200) });
    }
    const adapters = [...new Set([...this.adapters.values()].map((a) => a.constructor))].map((C) => ({ id: C.id, label: C.label, simulated: C.simulated }));
    this.socket.emit('gateway:heartbeat', {
      softwareVersion: `agent-${AGENT_VERSION}`,
      screens,
      agent: { agentVersion: AGENT_VERSION, platform: `${os.platform()} ${os.arch()} node ${process.versions.node}`.slice(0, 60), queueDepth: this.queue.depth, outboxDepth: this.queue.outboxDepth, adapters, lastError: this.lastError.slice(0, 300) },
    });
  }

  /** For the local simulator preview. */
  status() {
    return {
      connected: this.connected,
      authFailed: this.authFailed,
      lastError: this.lastError,
      queueDepth: this.queue.depth,
      outboxDepth: this.queue.outboxDepth,
      installedAdapters: adapterInfo(),
      screens: [...this.adapters.entries()].map(([screenId, a]) => ({ screenId, label: a.label, adapter: a.constructor.id, simulated: a.constructor.simulated, ...(typeof a.snapshot === 'function' ? a.snapshot() : {}) })),
      events: this.events.slice(0, 20),
    };
  }
}
