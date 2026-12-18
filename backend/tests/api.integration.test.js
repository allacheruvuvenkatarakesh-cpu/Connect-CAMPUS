// Integration tests against an in-memory MongoDB (downloads a MongoDB binary on first run).

import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { Announcement, AuditLog, Campus, Gateway, Screen, User } from '../src/models/index.js';
import { bearer } from './helpers/testUtils.js';

let mongo;
let app;
let auth; // Phase 2: screens and dashboard require authentication
const ids = {};

before(async () => {
  mongo = await MongoMemoryServer.create();
  await mongoose.connect(mongo.getUri());
  app = createApp();

  const campus = await Campus.create({ name: 'Test Campus', code: 'TEST' });
  const gateway = await Gateway.create({ name: 'Sim GW', campus: campus._id, isSimulated: true });
  const author = await User.create({ name: 'Author', email: 'author@test.local', passwordHash: 'x', role: 'staff' });
  const admin = await User.create({ name: 'Admin', email: 'admin@test.local', passwordHash: 'x', role: 'super_admin' });
  auth = bearer(admin);

  const sim = await Screen.create({
    name: 'Sim Screen', code: 'SIM-1', campus: campus._id, gateway: gateway._id, isDemo: true,
    dimensions: { widthPx: 256, heightPx: 64 }, controller: { brand: 'simulated', protocol: 'simulated' },
  });
  const online = await Screen.create({
    name: 'Online Screen', code: 'SIM-2', campus: campus._id, isDemo: true,
    dimensions: { widthPx: 256, heightPx: 64 }, lastHeartbeatAt: new Date(),
  });
  const hw = await Screen.create({
    name: 'Hardware Screen', code: 'HW-1', campus: campus._id, gateway: gateway._id, integrationMode: 'hardware',
    dimensions: { widthPx: 256, heightPx: 64 }, controller: { brand: 'unknown', protocol: 'unknown' },
  });

  await Announcement.create({
    title: 'Published notice', content: { text: 'Hello campus' }, createdBy: author._id,
    status: 'published', approvedBy: author._id, approvedAt: new Date(Date.now() - 864e5), publishedAt: new Date(), targetScreens: [sim._id],
  });
  await Announcement.create({
    title: 'Expired notice', content: { text: 'Old' }, createdBy: author._id, status: 'published',
    approvedBy: author._id, approvedAt: new Date(Date.now() - 864e5), publishedAt: new Date(Date.now() - 7200e3), endAt: new Date(Date.now() - 3600e3), targetScreens: [sim._id],
  });
  await Announcement.create({ title: 'Pending notice', content: { text: 'Wait' }, createdBy: author._id, status: 'pending' });
  await AuditLog.create({ action: 'system.test', entityType: 'System', message: 'test entry' });

  Object.assign(ids, { sim: sim._id, online: online._id, hw: hw._id });
});

after(async () => {
  await mongoose.disconnect();
  await mongo?.stop();
});

describe('Screens API', () => {
  it('lists screens with pagination meta', async () => {
    const res = await request(app).get('/api/screens?limit=2').set(auth).expect(200);
    assert.equal(res.body.data.length, 2);
    assert.equal(res.body.meta.total, 3);
    assert.equal(res.body.meta.totalPages, 2);
  });

  it('derives connection status from heartbeat evidence', async () => {
    const res = await request(app).get('/api/screens?limit=100').set(auth).expect(200);
    const byCode = Object.fromEntries(res.body.data.map((s) => [s.code, s.connectionStatus]));
    assert.equal(byCode['SIM-1'], 'unknown'); // never sent a heartbeat
    assert.equal(byCode['SIM-2'], 'online');
  });

  it('filters by derived status', async () => {
    const res = await request(app).get('/api/screens?status=online').set(auth).expect(200);
    assert.deepEqual(res.body.data.map((s) => s.code), ['SIM-2']);
  });

  it('returns 400 for a malformed id and 404 for a missing one', async () => {
    await request(app).get('/api/screens/not-an-id').set(auth).expect(400);
    await request(app).get(`/api/screens/${new mongoose.Types.ObjectId()}`).set(auth).expect(404);
  });

  it('explains demo status honestly', async () => {
    const res = await request(app).get(`/api/screens/${ids.sim}/status`).set(auth).expect(200);
    assert.equal(res.body.data.isDemo, true);
    assert.equal(res.body.data.connectionStatus, 'unknown');
    assert.match(res.body.data.note, /no physical screen/i);
    assert.equal(res.body.data.displayConfirmationSupported, false);
  });

  it('flags hardware screens whose controller is unidentified', async () => {
    const res = await request(app).get(`/api/screens/${ids.hw}/status`).set(auth).expect(200);
    assert.match(res.body.data.note, /not yet identified/i);
  });
});

describe('Phase 2 protection of Phase 1 routes', () => {
  it('screens and dashboard require a token', async () => {
    await request(app).get('/api/screens').expect(401);
    await request(app).get('/api/dashboard/summary').expect(401);
  });
});

describe('Simulator API', () => {
  it('serves only active published content for simulated screens', async () => {
    const res = await request(app).get(`/api/simulator/screens/${ids.sim}/content`).expect(200);
    assert.equal(res.body.data.mode, 'simulation');
    assert.equal(res.body.data.playlist.length, 1);
    assert.equal(res.body.data.playlist[0].title, 'Published notice');
  });

  it('refuses to simulate hardware screens', async () => {
    const res = await request(app).get(`/api/simulator/screens/${ids.hw}/content`).expect(409);
    assert.equal(res.body.error.code, 'CONFLICT');
  });
});

describe('Dashboard API', () => {
  it('returns aggregated counts', async () => {
    const res = await request(app).get('/api/dashboard/summary').set(auth).expect(200);
    const d = res.body.data;
    assert.equal(d.screens.total, 3);
    assert.equal(d.screens.online, 1);
    assert.equal(d.screens.unknown, 2);
    assert.equal(d.screens.hardware, 1);
    assert.equal(d.announcements.total, 3);
    assert.equal(d.announcements.pendingApproval, 1);
    assert.equal(d.announcements.published, 2);
    assert.equal(d.systemHealth.database, 'connected');
    assert.equal(d.recentActivity[0].actor.name, 'System');
  });
});

describe('Append-only logs', () => {
  it('blocks updates to audit logs', async () => {
    await assert.rejects(() => AuditLog.updateMany({}, { message: 'tampered' }), /append-only/);
  });
});
