import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import request from 'supertest';

// Phase 9 — LED jobs, hardware discovery, gateway status/test, and the FULL workflow with the
// real gateway agent (mock adapter) over HTTP + Socket.IO + in-memory MongoDB.
// Requirement names refer to the Phase 9 test list. No physical LED hardware is involved.

process.env.LED_MAX_RETRIES = '2';
process.env.LED_RATE_LIMIT_PER_MINUTE = '200';
process.env.GATEWAY_ACK_TIMEOUT_MS = '2000';

const { createApp } = await import('../src/app.js');
const { Announcement, AuditLog, Campus, Department, Gateway, PublishingLog, Screen } = await import('../src/models/index.js');
const { closeSocket } = await import('../src/socket/index.js');
const { initRealtime } = await import('../src/socket/realtime.js');
const { GatewayAgent } = await import('../../gateway-agent/src/agent.js');
const { bearer, createUser, startDb, stopDb } = await import('./helpers/testUtils.js');

let server;
let url;
const u = {};
const s = {};
let agent;
let gatewayId;
let gatewayKey;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function until(fn, ms = 5000) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (await fn()) return true;
    await sleep(50);
  }
  throw new Error('timed out');
}
const quiet = { debug() {}, info() {}, warn() {}, error() {} };
let seq = 0;
const approved = (over = {}) => {
  seq += 1;
  return Announcement.create({
    title: `LED job test ${seq}`,
    content: { text: `Exam notice ${seq}` },
    category: 'general',
    createdBy: u.staff._id,
    status: 'approved',
    approvedBy: u.principal._id,
    approvedAt: new Date(),
    targetScreens: [s.sim._id, s.board._id, s.unmapped._id],
    startAt: new Date(Date.now() - 3600e3),
    endAt: new Date(Date.now() + 48 * 3600e3),
    ...over,
  });
};
const api = (user) => ({
  get: (p) => request(server).get(`/api${p}`).set(bearer(user)),
  post: (p, b = {}) => request(server).post(`/api${p}`).set(bearer(user)).send(b),
  put: (p, b = {}) => request(server).put(`/api${p}`).set(bearer(user)).send(b),
});

before(async () => {
  await startDb();
  server = http.createServer(createApp());
  initRealtime(server);
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  url = `http://127.0.0.1:${server.address().port}`;
  const campus = await Campus.create({ name: 'LED College', code: 'LEDC' });
  const cse = await Department.create({ name: 'CSE', code: 'CSE', campus: campus._id });
  const simGw = await Gateway.create({ name: 'Simulated gateway', campus: campus._id, isSimulated: true, type: 'simulated' });
  s.sim = await Screen.create({ name: 'Browser sim', code: 'SIM-1', slug: 'sim-1', campus: campus._id, departments: [cse._id], gateway: simGw._id, dimensions: { widthPx: 384, heightPx: 96 } });
  u.admin = await createUser({ role: 'super_admin', email: 'admin@led.local' });
  u.principal = await createUser({ role: 'principal', email: 'principal@led.local' });
  u.staff = await createUser({ role: 'staff', email: 'staff@led.local', department: cse._id, campus: campus._id });
  u.operator = await createUser({ role: 'led_operator', email: 'operator@led.local' });
  u.viewer = await createUser({ role: 'viewer', email: 'viewer@led.local' });
  s.campus = campus;
  s.cse = cse;
});

after(async () => {
  await agent?.stop();
  await closeSocket();
  await stopDb();
});

describe('gateway registration and authentication', () => {
  it('only Super Admin registers a gateway; the key is shown once and stored hashed', async () => {
    await api(u.operator).post('/gateways', { name: 'Main gate gateway' }).expect(403);
    const r = await api(u.admin).post('/gateways', { name: 'Main gate gateway', type: 'pc', location: 'Admin block' }).expect(201);
    gatewayId = r.body.data.gateway._id;
    gatewayKey = r.body.data.apiKey;
    assert.match(gatewayKey, /^gk_/);
    const stored = await Gateway.findById(gatewayId).select('+apiKeyHash').lean();
    assert.ok(stored.apiKeyHash && stored.apiKeyHash !== gatewayKey);
    const list = await api(u.operator).get('/gateways').expect(200);
    assert.ok(!JSON.stringify(list.body).includes(gatewayKey));
  });

  it('hardware screens behind the gateway (one with a mock adapter, one not configured)', async () => {
    const hw = (code, slug) => Screen.create({ name: `${code} board`, code, slug, campus: s.campus._id, departments: [s.cse._id], gateway: gatewayId, integrationMode: 'hardware', controller: { brand: 'unknown', protocol: 'unknown', connectionType: 'wifi' }, dimensions: { widthPx: 96, heightPx: 16 }, capabilities: { image: false, video: false, displayConfirmation: false } });
    s.board = await hw('GATE-1', 'gate-1');
    s.unmapped = await hw('GATE-2', 'gate-2');
  });

  it('the gateway agent connects with its key; a wrong key is refused', async () => {
    const mk = (key) =>
      new GatewayAgent({
        config: { serverUrl: url, gatewayId, apiKey: key, dataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'gwl-')), heartbeatMs: 60000, ackTimeoutMs: 2000, maxAttempts: 2, retryBaseMs: 20, retryMaxMs: 50, queueLimit: 50, controllerSecrets: {}, mockMode: 'ok' },
        controllers: { [String(s.board._id)]: { adapter: 'mock', label: 'Gate board (mock)', settings: { widthPx: 96, heightPx: 16 } } },
        logger: quiet,
        tickMs: 20,
      });
    const bad = mk(`gk_${'z'.repeat(43)}`);
    await bad.start();
    await until(() => bad.authFailed);
    await bad.stop();
    agent = mk(gatewayKey);
    await agent.start();
    await until(() => agent.connected);
    await until(async () => (await Gateway.findById(gatewayId).lean()).agentInfo?.reportedAt);
  });
});

describe('gateway status and connection test', () => {
  it('status shows the agent, its SIMULATED adapter and last communication', async () => {
    const r = await api(u.operator).get(`/gateways/${gatewayId}/status`).expect(200);
    assert.equal(r.body.data.connected, true);
    assert.equal(r.body.data.agent.simulatedOnly, true);
    assert.ok(r.body.data.lastCommunicationAt);
    await api(u.viewer).get(`/gateways/${gatewayId}/status`).expect(403);
  });

  it('test-connection: round trip, per-screen health, reported as simulated; audited', async () => {
    const r = await api(u.operator).post(`/gateways/${gatewayId}/test-connection`, { screenIds: [String(s.board._id), String(s.unmapped._id)] }).expect(200);
    assert.equal(r.body.data.ok, true);
    assert.equal(r.body.data.simulatedOnly, true);
    const by = Object.fromEntries(r.body.data.screens.map((x) => [x.screenId, x]));
    assert.equal(by[String(s.board._id)].simulated, true);
    assert.equal(by[String(s.unmapped._id)].reachable, null);
    assert.ok(await AuditLog.exists({ action: 'gateway.test', entityId: gatewayId }));
    await api(u.staff).post(`/gateways/${gatewayId}/test-connection`).expect(403);
  });
});

describe('LED jobs', () => {
  let ann;
  let jobId;
  it('unapproved announcements are rejected', async () => {
    const draft = await approved({ status: 'draft' });
    await api(u.operator).post('/led/jobs', { announcementId: String(draft._id), screenIds: [String(s.board._id)] }).expect((r) => assert.ok([400, 409].includes(r.status), String(r.status)));
    const pending = await approved({ status: 'pending' });
    await api(u.operator).post('/led/jobs', { announcementId: String(pending._id), screenIds: [String(s.board._id)] }).expect((r) => assert.ok([400, 409].includes(r.status)));
    assert.equal(await PublishingLog.countDocuments({ announcement: { $in: [draft._id, pending._id] } }), 0);
  });

  it('staff and viewers cannot create jobs', async () => {
    ann = await approved();
    await api(u.staff).post('/led/jobs', { announcementId: String(ann._id), screenIds: [String(s.board._id)] }).expect(403);
    await api(u.viewer).get('/led/jobs').expect(403);
  });

  it('approved announcement → job → gateway → mock controller → "Controller accepted (simulated)"', async () => {
    const r = await api(u.operator).post('/led/jobs', { announcementId: String(ann._id), screenIds: [String(s.board._id)], requestId: 'req-0001-abcdef' }).expect(201);
    jobId = r.body.data.jobs[0]._id;
    await until(async () => (await PublishingLog.findById(jobId).lean()).state === 'accepted_by_controller');
    const job = (await api(u.operator).get(`/led/jobs/${jobId}`).expect(200)).body.data;
    assert.equal(job.isSimulated, true, 'the gateway used a SIMULATED adapter');
    assert.equal(job.stateLabel, 'Controller accepted (simulated)');
    assert.equal(job.physicalDisplayConfirmed, false);
    assert.deepEqual(job.history.map((h) => h.state).filter((x, i, a) => a.indexOf(x) === i), ['queued', 'gateway_received', 'accepted_by_controller']);
    assert.ok(job.history.some((h) => /SIMULATED/.test(h.detail)));
    assert.equal(agent.status().screens[0].current.text, ann.content.text);
  });

  it('duplicate prevention: the same requestId returns the same job; a second job while one is in flight is refused', async () => {
    const again = await api(u.operator).post('/led/jobs', { announcementId: String(ann._id), screenIds: [String(s.board._id)], requestId: 'req-0001-abcdef' }).expect(200);
    assert.equal(again.body.data.duplicate, true);
    assert.equal(again.body.data.jobs[0]._id, jobId);
    const ann2 = await approved();
    await PublishingLog.create({ attemptId: 'inflight-1', announcement: ann2._id, announcementTitle: ann2.title, screen: s.board._id, gateway: gatewayId, isSimulated: false, state: 'gateway_received' });
    const dup = await api(u.operator).post('/led/jobs', { announcementId: String(ann2._id), screenIds: [String(s.board._id)] }).expect(409);
    assert.equal(dup.body.error.code, 'DUPLICATE_JOB');
  });

  it('a screen without an adapter on the gateway fails honestly (NO_ADAPTER), and can be retried within the limit', async () => {
    const ann3 = await approved();
    const r = await api(u.operator).post('/led/jobs', { announcementId: String(ann3._id), screenIds: [String(s.unmapped._id)] }).expect(201);
    const id = r.body.data.jobs[0]._id;
    await until(async () => (await PublishingLog.findById(id).lean()).state === 'failed');
    const job = (await api(u.operator).get(`/led/jobs/${id}`).expect(200)).body.data;
    assert.equal(job.errorCode, 'NO_ADAPTER');
    assert.equal(job.retryable, true);
    const r1 = await api(u.operator).post(`/led/jobs/${id}/retry`).expect(200);
    await until(async () => (await PublishingLog.findById(r1.body.data._id).lean()).state === 'failed');
    const r2 = await api(u.operator).post(`/led/jobs/${r1.body.data._id}/retry`).expect(200);
    await until(async () => (await PublishingLog.findById(r2.body.data._id).lean()).state === 'failed');
    const limit = await api(u.operator).post(`/led/jobs/${r2.body.data._id}/retry`).expect(409);
    assert.equal(limit.body.error.code, 'RETRY_LIMIT_REACHED');
  });

  it('simulator screens are always reported as simulated; list filters work', async () => {
    const ann4 = await approved();
    const r = await api(u.operator).post('/led/jobs', { announcementId: String(ann4._id), screenIds: [String(s.sim._id)] }).expect(201);
    assert.equal(r.body.data.jobs[0].isSimulated, true);
    const failed = await api(u.operator).get('/led/jobs?state=failed').expect(200);
    assert.ok(failed.body.data.every((j) => j.state === 'failed'));
    const pending = await api(u.operator).get('/led/jobs?pending=true').expect(200);
    assert.ok(pending.body.data.every((j) => ['queued', 'gateway_received', 'accepted_by_controller'].includes(j.state)));
    const real = await api(u.operator).get('/led/jobs?simulated=false').expect(200);
    assert.ok(real.body.data.every((j) => j.isSimulated === false));
  });

  it('network disconnection: jobs whose gateway drops become UNKNOWN, never confirmed', async () => {
    const ann5 = await approved();
    const log = await PublishingLog.create({ attemptId: 'drop-1', announcement: ann5._id, announcementTitle: ann5.title, screen: s.board._id, gateway: gatewayId, isSimulated: false, state: 'gateway_received' });
    await agent.stop();
    await until(async () => (await PublishingLog.findById(log._id).lean()).state === 'unknown');
    assert.equal((await Gateway.findById(gatewayId).lean()).status, 'offline');
    const t = await api(u.operator).post(`/gateways/${gatewayId}/test-connection`).expect(200);
    assert.equal(t.body.data.code, 'GATEWAY_OFFLINE');
  });

  it('gateway recovery: the agent reconnects and new jobs flow again', async () => {
    await agent.start();
    await until(() => agent.connected);
    const ann6 = await approved();
    const r = await api(u.operator).post('/led/jobs', { announcementId: String(ann6._id), screenIds: [String(s.board._id)] }).expect(201);
    await until(async () => (await PublishingLog.findById(r.body.data.jobs[0]._id).lean()).state === 'accepted_by_controller');
  });

  it('operator summary: simulator mode while only simulated adapters exist', async () => {
    const r = await api(u.operator).get('/led/summary').expect(200);
    assert.equal(r.body.data.simulatorMode, true);
    assert.equal(r.body.data.realHardwareActive, false);
    assert.ok(r.body.data.screens.some((x) => x.code === 'GATE-1'));
    assert.ok(r.body.data.recentFailed.length >= 1);
  });
});

describe('hardware discovery', () => {
  it('operator records facts with confidence; readiness and missing information are computed', async () => {
    const body = {
      fields: {
        managingApp: { value: 'LedArt Lite', status: 'verified', source: 'ledart_lite_app' },
        manufacturer: { value: 'Shenzhen Huidu Technology (app publisher)', status: 'reported', source: 'ledart_lite_app', note: 'Inferred from the app; confirm on the controller label' },
        resolutionWidth: { value: '96', status: 'reported', source: 'ledart_lite_app' },
        ipAddress: { value: '', status: 'unknown' },
      },
      checklist: { appScreensRecorded: true },
      notes: 'Board at the main gate',
    };
    const r = await api(u.operator).put(`/screens/${s.board._id}/hardware`, body).expect(200);
    assert.equal(r.body.data.profile.fields.managingApp.value, 'LedArt Lite');
    assert.equal(r.body.data.readiness.readiness, 'partially_identified');
    assert.ok(r.body.data.readiness.missing.includes('Controller model'));
    assert.ok(await AuditLog.exists({ action: 'screen.hardware.update', entityId: s.board._id }));
  });

  it('validates values; verified facts need a source; no password fields exist', async () => {
    const bad = await api(u.operator).put(`/screens/${s.board._id}/hardware`, { fields: { ipAddress: { value: '999.1.1.1', status: 'reported' }, model: { value: 'HD-W62', status: 'verified' } } }).expect(400);
    assert.deepEqual(bad.body.error.details.map((d) => d.field).sort(), ['fields.ipAddress', 'fields.model']);
    await api(u.operator).put(`/screens/${s.board._id}/hardware`, { fields: { password: { value: 'admin', status: 'reported' } } }).expect(400);
  });

  it('only operators/admins edit; principal can read; staff cannot', async () => {
    await api(u.staff).put(`/screens/${s.board._id}/hardware`, { notes: 'x' }).expect(403);
    await api(u.principal).put(`/screens/${s.board._id}/hardware`, { notes: 'x' }).expect(403);
    await api(u.principal).get(`/screens/${s.board._id}/hardware`).expect(200);
    await api(u.staff).get(`/screens/${s.board._id}/hardware`).expect(403);
  });
});
