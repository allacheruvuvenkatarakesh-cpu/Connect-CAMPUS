import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import { Server } from 'socket.io';
import { GatewayAgent } from '../src/agent.js';

// Phase 9 — the gateway agent against a FAKE backend that speaks the CampusConnect "/gateway"
// Socket.IO protocol (auth handshake, gateway:publish/test/clear, gateway:delivery/heartbeat).
// No real backend, no LED hardware.

const GW = 'a1b2c3d4e5f6a7b8c9d0e1f2';
const KEY = `gk_${'k'.repeat(43)}`;
const SCREEN = {
  ok: '111111111111111111111111',
  flaky: '222222222222222222222222',
  offline: '333333333333333333333333',
  reject: '444444444444444444444444',
  none: '555555555555555555555555',
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function until(fn, ms = 4000) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (await fn()) return true;
    await sleep(25);
  }
  throw new Error('timed out waiting');
}

// ---- fake backend
const deliveries = [];
const heartbeats = [];
let ackMode = 'ok'; // ok | none
const httpServer = http.createServer();
const ioServer = new Server(httpServer);
const nsp = ioServer.of('/gateway');
nsp.use((socket, next) => {
  const { gatewayId, apiKey } = socket.handshake.auth || {};
  if (gatewayId === GW && apiKey === KEY) return next();
  const err = new Error('Gateway authentication failed');
  err.data = { code: 'GATEWAY_AUTH_FAILED' };
  return next(err);
});
nsp.on('connection', (socket) => {
  socket.on('gateway:delivery', (p, ack) => {
    deliveries.push(p);
    if (ackMode === 'ok') ack({ ok: true, state: p.state });
  });
  socket.on('gateway:heartbeat', (p) => heartbeats.push(p));
});
const publish = (payload) => nsp.timeout(3000).emitWithAck('gateway:publish', payload).then((r) => r[0]);
let n = 0;
const job = (screenId, text = 'Internal exam tomorrow 10 AM', extra = {}) => {
  n += 1;
  return { logId: `${String(n).padStart(4, '0')}${'b'.repeat(20)}`, attemptId: `att-${n}`, screen: { id: screenId, code: 'S' }, content: { contentType: 'scrolling_text', text, displaySettings: { textColor: '#ff0000' } }, ...extra };
};

let port;
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'gwa-'));
const quiet = { debug() {}, info() {}, warn() {}, error() {} };
const controllers = Object.fromEntries(['ok', 'flaky', 'offline', 'reject'].map((m) => [SCREEN[m], { adapter: 'mock', label: m, settings: { mode: m, widthPx: 96, heightPx: 16 } }]));
const makeAgent = ({ key = KEY, dir = tmp() } = {}) =>
  new GatewayAgent({
    config: { serverUrl: `http://127.0.0.1:${port}`, gatewayId: GW, apiKey: key, dataDir: dir, heartbeatMs: 60000, ackTimeoutMs: 400, maxAttempts: 3, retryBaseMs: 30, retryMaxMs: 80, queueLimit: 50, controllerSecrets: {}, mockMode: 'ok' },
    controllers,
    logger: quiet,
    tickMs: 20,
  });

let agent;
before(async () => {
  await new Promise((r) => httpServer.listen(0, '127.0.0.1', r));
  port = httpServer.address().port;
});
after(async () => {
  await agent?.stop();
  ioServer.close();
  httpServer.close();
});

describe('gateway authentication', () => {
  it('a wrong key is refused and reported without the key', async () => {
    const bad = makeAgent({ key: `gk_${'w'.repeat(43)}` });
    await bad.start();
    await until(() => bad.authFailed);
    assert.equal(bad.connected, false);
    assert.match(bad.lastError, /authentication failed/);
    assert.ok(!bad.lastError.includes('gk_'));
    await bad.stop();
  });

  it('the right key connects and the heartbeat reports simulated adapters', async () => {
    agent = makeAgent();
    await agent.start();
    await until(() => agent.connected);
    await until(() => heartbeats.length > 0);
    const hb = heartbeats.at(-1);
    assert.deepEqual(hb.agent.adapters, [{ id: 'mock', label: 'Mock LED controller (SIMULATED — no hardware)', simulated: true }]);
    assert.ok(hb.screens.every((s) => s.simulated === true));
    assert.equal(hb.screens.find((s) => s.screenId === SCREEN.offline).reachable, false);
  });
});

describe('job delivery and status accuracy', () => {
  it('queues a valid job, the mock accepts it, the report says SIMULATED — never display_confirmed', async () => {
    const j = job(SCREEN.ok);
    const ack = await publish(j);
    assert.deepEqual([ack.received, ack.adapter, ack.simulated], [true, 'mock', true]);
    await until(() => deliveries.some((d) => d.logId === j.logId));
    const reports = deliveries.filter((d) => d.logId === j.logId);
    assert.deepEqual(reports.map((r) => r.state), ['accepted_by_controller']);
    assert.equal(reports[0].simulated, true);
    await sleep(100);
    assert.ok(!deliveries.some((d) => d.state === 'display_confirmed'));
    const board = agent.status().screens.find((s) => s.screenId === SCREEN.ok);
    assert.equal(board.current.text, 'Internal exam tomorrow 10 AM');
    assert.equal(board.current.color, 'red');
  });

  it('refuses jobs it cannot handle: no adapter, invalid, unsupported or too long', async () => {
    assert.equal((await publish(job(SCREEN.none))).code, 'NO_ADAPTER');
    assert.equal((await publish({ logId: 'nope' })).code, 'INVALID_JOB');
    assert.equal((await publish(job(SCREEN.ok, 'x', { content: { contentType: 'video', text: 'x' } }))).code, 'UNSUPPORTED_CONTENT');
    assert.equal((await publish(job(SCREEN.ok, 'y'.repeat(600)))).code, 'TEXT_TOO_LONG');
  });

  it('duplicate jobs are acknowledged but delivered once', async () => {
    const j = job(SCREEN.ok, 'Duplicate test');
    await publish(j);
    const again = await publish(j);
    assert.equal(again.duplicate, true);
    await until(() => deliveries.some((d) => d.logId === j.logId));
    await sleep(150);
    assert.equal(deliveries.filter((d) => d.logId === j.logId).length, 1);
  });
});

describe('retry handling', () => {
  it('a temporary controller error is retried with backoff and then succeeds', async () => {
    const j = job(SCREEN.flaky);
    await publish(j);
    await until(() => deliveries.some((d) => d.logId === j.logId));
    assert.deepEqual(deliveries.filter((d) => d.logId === j.logId).map((d) => d.state), ['accepted_by_controller']);
    assert.ok(agent.events.some((e) => e.type === 'retry' && e.logId === j.logId));
  });

  it('an unreachable controller fails after the attempt limit', async () => {
    const j = job(SCREEN.offline);
    await publish(j);
    await until(() => deliveries.some((d) => d.logId === j.logId));
    const r = deliveries.find((d) => d.logId === j.logId);
    assert.equal(r.state, 'failed');
    assert.equal(r.code, 'CONTROLLER_UNREACHABLE');
    assert.match(r.detail, /after 3 attempts/);
  });

  it('a controller refusal fails at once (not retried)', async () => {
    const j = job(SCREEN.reject);
    await publish(j);
    await until(() => deliveries.some((d) => d.logId === j.logId));
    assert.equal(deliveries.find((d) => d.logId === j.logId).code, 'CONTROLLER_REJECTED');
    assert.ok(!agent.events.some((e) => e.type === 'retry' && e.logId === j.logId));
  });
});

describe('network disconnection and recovery', () => {
  it('reports are kept while the backend does not answer and sent after reconnecting', async () => {
    ackMode = 'none';
    const j = job(SCREEN.ok, 'Sent during an outage');
    await publish(j);
    await until(() => agent.queue.outboxDepth > 0 && !agent.flushing);
    ackMode = 'ok';
    agent.socket.io.engine.close(); // network drop: the client reconnects by itself
    await until(() => agent.queue.outboxDepth === 0, 8000);
    assert.ok(deliveries.filter((d) => d.logId === j.logId && d.state === 'accepted_by_controller').length >= 1);
  });

  it('a restarted gateway resumes its queued jobs and unsent reports from disk', async () => {
    const dir = tmp();
    const first = makeAgent({ dir });
    // queue a job while the agent is NOT connected to anything
    first.queue.load();
    first.queue.enqueue({ logId: 'f'.repeat(24), attemptId: 'x', screenId: SCREEN.ok, message: { text: 'Survives restart', effect: 'static', speed: 5 }, adapter: 'mock', simulated: true });
    first.queue.addReport({ logId: 'e'.repeat(24), state: 'failed', code: 'CONTROLLER_UNREACHABLE', detail: 'old', simulated: true, adapter: 'mock' });
    const second = makeAgent({ dir });
    await second.start();
    await until(() => deliveries.some((d) => d.logId === 'f'.repeat(24)) && deliveries.some((d) => d.logId === 'e'.repeat(24)), 6000);
    assert.equal(second.queue.depth, 0);
    await until(() => second.queue.outboxDepth === 0);
    await second.stop();
    await until(async () => (await nsp.fetchSockets()).length === 1); // the server notices the disconnect
  });
});

describe('connection test', () => {
  it('answers gateway:test with adapters and per-screen health, marked simulated', async () => {
    const [r] = await nsp.timeout(3000).emitWithAck('gateway:test', { screenIds: [SCREEN.ok, SCREEN.offline, SCREEN.none] });
    assert.equal(r.ok, true);
    assert.match(r.detail, /SIMULATED/);
    const by = Object.fromEntries(r.screens.map((s) => [s.screenId, s]));
    assert.equal(by[SCREEN.ok].reachable, true);
    assert.equal(by[SCREEN.ok].simulated, true);
    assert.equal(by[SCREEN.offline].reachable, false);
    assert.equal(by[SCREEN.none].reachable, null);
  });
});
