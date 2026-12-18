import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import { Server } from 'socket.io';
import { io as ioClient } from 'socket.io-client';

// Phase 9 — CONTRACT TEST between the REAL backend "/gateway" namespace (gatewayService) and the
// REAL gateway agent (../gateway-agent). Only the MongoDB lookups are replaced by in-memory stubs,
// so this runs without a database. It proves both sides speak the same protocol and that the
// backend applies the Phase 9 rules to what the agent reports. No LED hardware is involved.

const { Gateway, PublishingLog, Screen } = await import('../src/models/index.js');
const gw = await import('../src/services/gatewayService.js');
const { GatewayAgent } = await import('../../gateway-agent/src/agent.js');

const GW_ID = '65a1b2c3d4e5f6a7b8c9d0e1';
const KEY = `gk_${crypto.randomBytes(32).toString('base64url')}`;
const SCREEN_ID = '65a1b2c3d4e5f6a7b8c9d0f1';
const LOG_ID = '65a1b2c3d4e5f6a7b8c9d0a1';
const sha = (s) => crypto.createHash('sha256').update(s).digest('hex');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function until(fn, ms = 4000) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (await fn()) return;
    await sleep(25);
  }
  throw new Error('timed out');
}

// ---- in-memory stand-ins for the three models the namespace touches
const chain = (value) => ({ select: () => chain(value), lean: () => chain(value), populate: () => chain(value), then: (res, rej) => Promise.resolve(typeof value === 'function' ? value() : value).then(res, rej) });
const db = {
  gateway: { _id: GW_ID, name: 'Lab gateway', isActive: true, isSimulated: false, apiKeyHash: sha(KEY) },
  log: { _id: LOG_ID, gateway: GW_ID, screen: SCREEN_ID, isSimulated: false, state: 'gateway_received' },
  screen: { _id: SCREEN_ID, integrationMode: 'hardware', capabilities: { displayConfirmation: false } },
  updates: [],
};
const originals = [];
const stub = (Model, name, fn) => {
  originals.push([Model, name, Model[name]]);
  Model[name] = fn;
};
stub(Gateway, 'findById', (id) => chain(String(id) === GW_ID ? db.gateway : null));
stub(Gateway, 'updateOne', (filter, update) => {
  db.updates.push({ model: 'Gateway', update });
  return Promise.resolve({ modifiedCount: 1 });
});
stub(PublishingLog, 'findById', (id) => chain(String(id) === LOG_ID ? { ...db.log } : null));
stub(PublishingLog, 'updateOne', (filter, update) => {
  db.updates.push({ model: 'PublishingLog', filter, update });
  if (update.$set?.isSimulated) db.log.isSimulated = true;
  return Promise.resolve({ modifiedCount: 1 });
});
stub(PublishingLog, 'find', () => chain([]));
stub(Screen, 'findById', () => chain(db.screen));
stub(Screen, 'updateMany', () => Promise.resolve({ modifiedCount: 0 }));

const delivered = [];
gw.onGatewayDelivery(async (log, state, detail, code) => {
  delivered.push({ logId: String(log._id), state, detail, code });
  return { state };
});

const httpServer = http.createServer();
const io = new Server(httpServer);
gw.registerGatewayNamespace(io);
let url;
let agent;
const quiet = { debug() {}, info() {}, warn() {}, error() {} };

before(async () => {
  await new Promise((r) => httpServer.listen(0, '127.0.0.1', r));
  url = `http://127.0.0.1:${httpServer.address().port}`;
});
after(async () => {
  await agent?.stop();
  await until(() => !gw.isGatewayConnected(GW_ID)); // let the backend finish its disconnect handling
  await sleep(50);
  io.close();
  httpServer.close();
  for (const [M, name, fn] of originals) M[name] = fn;
});

const makeAgent = (key = KEY) =>
  new GatewayAgent({
    config: { serverUrl: url, gatewayId: GW_ID, apiKey: key, dataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'gwc-')), heartbeatMs: 60000, ackTimeoutMs: 1000, maxAttempts: 2, retryBaseMs: 20, retryMaxMs: 50, queueLimit: 10, controllerSecrets: {}, mockMode: 'ok' },
    controllers: { [SCREEN_ID]: { adapter: 'mock', label: 'Main gate (mock)', settings: { widthPx: 96, heightPx: 16, colorMode: 'single_color' } } },
    logger: quiet,
    tickMs: 20,
  });

describe('gateway registration & authentication (real verifyGatewayKey)', () => {
  it('a wrong key is refused by the backend', async () => {
    const bad = makeAgent(`gk_${'x'.repeat(43)}`);
    await bad.start();
    await until(() => bad.authFailed);
    assert.equal(gw.isGatewayConnected(GW_ID), false);
    await bad.stop();
  });

  it('the registered key connects; the heartbeat stores the agent self-report', async () => {
    agent = makeAgent();
    await agent.start();
    await until(() => gw.isGatewayConnected(GW_ID));
    await until(() => db.updates.some((u) => u.model === 'Gateway' && u.update.$set?.agentInfo));
    const info = db.updates.find((u) => u.update.$set?.agentInfo).update.$set.agentInfo;
    assert.equal(info.agentVersion, '0.9.0');
    assert.deepEqual(info.adapters.map((a) => [a.id, a.simulated]), [['mock', true]]);
    assert.equal(info.screens[0].screenId, SCREEN_ID);
  });
});

describe('job → agent → mock controller → report (real sendToGateway + report rules)', () => {
  it('the backend hands a job to the agent and learns it is SIMULATED', async () => {
    const res = await gw.sendToGateway(GW_ID, {
      logId: LOG_ID,
      attemptId: 'attempt-1',
      screen: { id: SCREEN_ID, code: 'GATE', dimensions: { widthPx: 96, heightPx: 16 } },
      content: { contentType: 'scrolling_text', text: 'Internal examination tomorrow', displaySettings: { textColor: '#ff0000' } },
    });
    assert.deepEqual([res.ok, res.simulated, res.adapter], [true, true, 'mock']);
  });

  it('the agent reports "accepted by controller"; the backend marks the delivery simulated', async () => {
    await until(() => delivered.some((d) => d.state === 'accepted_by_controller'));
    const d = delivered.find((x) => x.state === 'accepted_by_controller');
    assert.match(d.detail, /simulated controller/);
    assert.ok(db.updates.some((u) => u.model === 'PublishingLog' && u.update.$set?.isSimulated === true && u.update.$set.adapter === 'gateway:mock'));
    assert.ok(!delivered.some((x) => x.state === 'display_confirmed'));
  });

  it('the backend refuses a fake "display confirmed" from a simulated or unconfirmable source', async () => {
    const raw = ioClient(`${url}/gateway`, { auth: { gatewayId: GW_ID, apiKey: KEY }, transports: ['websocket'] });
    await new Promise((r) => raw.on('connect', r));
    const a = await raw.timeout(2000).emitWithAck('gateway:delivery', { logId: LOG_ID, state: 'display_confirmed', simulated: true, displayConfirmedByController: true });
    assert.equal(a.code, 'SIMULATED_CANNOT_CONFIRM');
    db.log.isSimulated = false;
    const b = await raw.timeout(2000).emitWithAck('gateway:delivery', { logId: LOG_ID, state: 'display_confirmed', displayConfirmedByController: true });
    assert.equal(b.code, 'CONFIRMATION_NOT_SUPPORTED');
    const c = await raw.timeout(2000).emitWithAck('gateway:delivery', { logId: LOG_ID, state: 'gateway_received' });
    assert.equal(c.code, 'STATE_NOT_REPORTABLE');
    const bad = await raw.timeout(2000).emitWithAck('gateway:heartbeat', { agent: { apiKey: 'x' } });
    assert.equal(bad.code, 'INVALID_HEARTBEAT');
    raw.disconnect();
    assert.ok(!delivered.some((x) => x.state === 'display_confirmed'));
  });

  it('a report about another gateway’s delivery is refused', async () => {
    db.log.gateway = '65a1b2c3d4e5f6a7b8c9ffff';
    const raw = ioClient(`${url}/gateway`, { auth: { gatewayId: GW_ID, apiKey: KEY }, transports: ['websocket'] });
    await new Promise((r) => raw.on('connect', r));
    const r = await raw.timeout(2000).emitWithAck('gateway:delivery', { logId: LOG_ID, state: 'failed', detail: 'x' });
    assert.equal(r.ok, false);
    raw.disconnect();
    db.log.gateway = GW_ID;
  });
});

describe('connection test (real testGatewayConnection)', () => {
  it('round trip with per-screen health, reported as simulated only', async () => {
    const r = await gw.testGatewayConnection(GW_ID, { screenIds: [SCREEN_ID], timeoutMs: 3000 });
    assert.equal(r.ok, true);
    assert.equal(r.simulatedOnly, true);
    assert.equal(r.screens[0].reachable, true);
    assert.equal(r.screens[0].simulated, true);
    assert.ok(r.latencyMs >= 0);
  });

  it('an offline gateway is reported as offline', async () => {
    const r = await gw.testGatewayConnection('65a1b2c3d4e5f6a7b8c9eeee');
    assert.equal(r.code, 'GATEWAY_OFFLINE');
  });
});
