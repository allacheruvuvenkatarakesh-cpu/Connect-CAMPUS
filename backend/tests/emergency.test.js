import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import { io as connect } from 'socket.io-client';
import request from 'supertest';

// Phase 6 — emergency alerts: authorisation, priority publishing, override, expiry, cancellation,
// restore of the previous content, history and audit. Real HTTP + Socket.IO + in-memory MongoDB.
process.env.UPLOAD_DIR = await fs.mkdtemp(path.join(os.tmpdir(), 'scl-emerg-'));

const { createApp } = await import('../src/app.js');
const { Announcement, ApprovalLog, AuditLog, Campus, Department, DisplayContent, EmergencyAlert, Gateway, Job, Notification, Schedule, Screen } = await import('../src/models/index.js');
const { planAll, runDue } = await import('../src/jobs/scheduleWorker.js');
const { signAccessToken } = await import('../src/services/tokenService.js');
const { closeSocket } = await import('../src/socket/index.js');
const { initRealtime } = await import('../src/socket/realtime.js');
const { bearer, createUser, startDb, stopDb } = await import('./helpers/testUtils.js');
const { MIN, SEC, liveWindowBody, plus } = await import('./helpers/phase6.js');

let server;
let url;
const u = {};
const s = {};
const sockets = [];

const track = (sock) => (sockets.push(sock), sock);
function once(sock, event, predicate = () => true, ms = 4000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      sock.off(event, handler);
      reject(new Error(`Timed out waiting for "${event}"`));
    }, ms);
    function handler(p) {
      if (!predicate(p)) return;
      clearTimeout(timer);
      sock.off(event, handler);
      resolve(p);
    }
    sock.on(event, handler);
  });
}
const connected = (sock) => (sock.connected ? Promise.resolve() : once(sock, 'connect'));
function openDisplay(screen) {
  const sock = track(connect(`${url}/display`, { auth: { screen }, transports: ['websocket'], reconnection: false, forceNew: true }));
  sock.received = [];
  sock.syncs = [];
  sock.on('display:content', (item, ack) => {
    sock.received.push(item);
    ack({ accepted: true, rendered: true });
  });
  sock.on('display:sync', (feed) => sock.syncs.push(feed));
  return sock;
}
const userSocket = (user) => track(connect(url, { auth: { token: signAccessToken(user) }, transports: ['websocket'], reconnection: false, forceNew: true }));
const feed = async (slug) => (await request(server).get(`/api/display/screens/${slug}`).expect(200)).body.data;
const inMinutes = (n) => new Date(Date.now() + n * MIN).toISOString();
const createAlert = (user, over = {}) =>
  request(server)
    .post('/api/emergency')
    .set(bearer(user))
    .send({ title: 'Fire drill', message: 'Leave the building by the nearest exit', severity: 'high', targetScreens: [String(s.e1._id), String(s.e2._id)], endAt: inMinutes(10), ...over });
const act = (user, id, action, body = {}) => request(server).post(`/api/emergency/${id}/${action}`).set(bearer(user)).send(body);

before(async () => {
  await startDb();
  server = http.createServer(createApp());
  initRealtime(server);
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  url = `http://127.0.0.1:${server.address().port}`;

  const campus = await Campus.create({ name: 'Emergency College', code: 'EC' });
  const dept = await Department.create({ name: 'Admin', code: 'ADM', campus: campus._id });
  const gw = await Gateway.create({ name: 'Simulated gateway', campus: campus._id, isSimulated: true, type: 'simulated' });
  const sim = (code, slug) => Screen.create({ name: `${code} LED`, code, slug, campus: campus._id, departments: [dept._id], gateway: gw._id, dimensions: { widthPx: 384, heightPx: 96 } });
  s.e1 = await sim('EM-1', 'em-1');
  s.e2 = await sim('EM-2', 'em-2');

  u.admin = await createUser({ role: 'super_admin', email: 'admin@e.local' }); // NOT authorised to approve
  u.approver = await createUser({ role: 'super_admin', email: 'approver@e.local', canApproveAnnouncements: true });
  u.principal = await createUser({ role: 'principal', email: 'principal@e.local' });
  u.staff = await createUser({ role: 'staff', email: 'staff@e.local', department: dept._id, campus: campus._id });
  u.operator = await createUser({ role: 'led_operator', email: 'operator@e.local' });
  u.viewer = await createUser({ role: 'viewer', email: 'viewer@e.local' });

  s.page1 = openDisplay('em-1');
  s.page2 = openDisplay('em-2');
  await Promise.all([connected(s.page1), connected(s.page2)]);

  // Content that is already showing: a scheduled announcement (live now) and a manual one.
  const mk = (title) =>
    Announcement.create({
      title, content: { text: title }, category: 'general', createdBy: u.staff._id, status: 'approved', approvedBy: u.principal._id, approvedAt: new Date(),
      targetScreens: [s.e1._id, s.e2._id], startAt: new Date(Date.now() - 3600e3), endAt: new Date(Date.now() + 48 * 3600e3),
    });
  s.schedAnn = await mk('Exam timetable (scheduled)');
  s.manualAnn = await mk('Library hours (manual)');
  const r = await request(server).post('/api/schedules').set(bearer(u.operator)).send({ announcementId: String(s.schedAnn._id), screenIds: [String(s.e1._id), String(s.e2._id)], ...liveWindowBody(50) }).expect(201);
  s.schedule = r.body.data;
  await runDue(new Date());
  await request(server).post('/api/display/publish').set(bearer(u.operator)).send({ announcementId: String(s.manualAnn._id), screenIds: [String(s.e1._id)] }).expect(200);
});

after(async () => {
  for (const sock of sockets) sock.disconnect();
  await closeSocket();
  await stopDb();
  await fs.rm(process.env.UPLOAD_DIR, { recursive: true, force: true });
});

describe('baseline', () => {
  it('scheduled and manual content are showing before any emergency', async () => {
    const f = await feed('em-1');
    assert.equal(f.emergencyOverride, false);
    assert.equal(f.nowPlayingIds.length, 2);
    assert.equal((await Schedule.findById(s.schedule._id)).status, 'active');
  });
});

// ================================================================= 12. unauthorized emergency publishing
describe('12. authorisation: who may create, approve and publish', () => {
  it('only Principal / Super Admin create; Staff, Operators and Viewers cannot', async () => {
    await createAlert(u.staff).expect(403);
    await createAlert(u.operator).expect(403);
    await request(server).get('/api/emergency').set(bearer(u.viewer)).expect(403);
    await request(server).post('/api/emergency').send({}).expect(401);
    const bad = await createAlert(u.principal, { severity: 'extreme' }).expect(400);
    assert.equal(bad.body.error.details[0].field, 'severity');
    await createAlert(u.principal, { endAt: new Date(Date.now() - MIN).toISOString() }).expect(400);
    await createAlert(u.principal, { endAt: new Date(Date.now() + 100 * 3600e3).toISOString() }).expect(400); // > 72 h
  });

  it('a pending alert notifies approvers live and cannot be published', async () => {
    const sock = userSocket(u.approver);
    await connected(sock);
    const ev = once(sock, 'emergency:created');
    const r = await createAlert(u.principal).expect(201);
    s.alert = r.body.data;
    assert.equal(s.alert.status, 'pending_approval');
    assert.equal((await ev).id, s.alert._id);
    assert.ok(await Notification.exists({ recipient: u.approver._id, type: 'emergency_pending' }));
    const p = await act(u.operator, s.alert._id, 'publish').expect(409);
    assert.equal(p.body.error.code, 'NOT_APPROVED');
    assert.equal(await DisplayContent.countDocuments({ emergencyAlert: s.alert._id }), 0);
  });

  it('approval needs emergency authority, and no self-approval of a non-critical alert', async () => {
    await act(u.operator, s.alert._id, 'approve').expect(403);
    await act(u.staff, s.alert._id, 'approve').expect(403);
    await act(u.admin, s.alert._id, 'approve').expect(403); // Super Admin without approval authorisation
    const self = await act(u.principal, s.alert._id, 'approve').expect(403);
    assert.equal(self.body.error.code, 'SELF_APPROVAL_NOT_ALLOWED');
    assert.ok(await AuditLog.exists({ action: 'emergency.approve', outcome: 'denied', entityId: s.alert._id }), 'denied attempts are audited');
  });

  it('an authorised approver approves; the approval is recorded like any announcement approval', async () => {
    const r = await act(u.approver, s.alert._id, 'approve', { comment: 'Confirmed with security' }).expect(200);
    assert.equal(r.body.data.status, 'approved');
    assert.equal(r.body.data.approvedBy.name, u.approver.name);
    const ann = await Announcement.findById(r.body.data.announcementId);
    assert.equal(ann.status, 'approved');
    assert.equal(ann.isEmergency, true);
    assert.equal(String(ann.approvedBy), String(u.approver._id));
    assert.ok(await ApprovalLog.exists({ announcement: ann._id, action: 'emergency_authorized' }));
    await act(u.approver, s.alert._id, 'approve').expect(409); // already decided
  });

  it('only users with emergency:publish may publish it', async () => {
    await act(u.viewer, s.alert._id, 'publish').expect(403);
    await act(u.staff, s.alert._id, 'publish').expect(403);
    await request(server).post(`/api/emergency/${s.alert._id}/publish`).expect(401);
  });
});

// ================================================================= 6. emergency priority override
describe('6. priority publishing overrides the screen without destroying schedules', () => {
  it('publishing delivers to every target screen and only the alert plays', async () => {
    const sock = userSocket(u.staff); // every signed-in user is told
    await connected(sock);
    const ev = once(sock, 'emergency:published', (p) => p.id === s.alert._id);
    const r = await act(u.operator, s.alert._id, 'publish').expect(200);
    assert.equal(r.body.data.status, 'active');
    assert.equal(r.body.data.deliveries.length, 2);
    for (const d of r.body.data.deliveries) {
      assert.equal(d.state, 'display_confirmed');
      assert.match(d.stateLabel, /simulated/i, 'a simulated display is never reported as a physical LED');
    }
    await ev;
    const item = s.page1.received.find((i) => i.emergencyAlertId === s.alert._id);
    assert.equal(item.tier, 4);
    assert.equal(item.severity, 'high');

    const f = await feed('em-1');
    assert.equal(f.emergencyOverride, true);
    assert.deepEqual(f.nowPlayingIds.length, 1);
    assert.equal(f.playlist.find((p) => p.id === f.nowPlayingIds[0]).emergencyAlertId, s.alert._id);
    // nothing else was destroyed
    assert.equal((await Schedule.findById(s.schedule._id)).status, 'active');
    assert.equal(await DisplayContent.countDocuments({ schedule: s.schedule._id, status: 'active' }), 2);
    assert.equal(await DisplayContent.countDocuments({ announcement: s.manualAnn._id, status: 'active' }), 1);
    assert.ok(await Job.exists({ type: 'emergency.expire', uniqueKey: `emerg:${s.alert._id}:expire`, status: 'queued' }));
  });

  it('a second publish of the same alert is refused', async () => {
    await act(u.operator, s.alert._id, 'publish').expect(409);
  });
});

// ================================================================= 7. expiry and 8. restore
describe('7. emergency expiry and 8. restore of the previous content', () => {
  it('at its expiry time the alert leaves the screens and the schedule plays again', async () => {
    const sock = userSocket(u.operator);
    await connected(sock);
    const ev = once(sock, 'emergency:expired', (p) => p.id === s.alert._id);
    const syncs = s.page1.syncs.length;
    const alert = await EmergencyAlert.findById(s.alert._id);
    await runDue(plus(alert.endAt, SEC));
    await ev;
    assert.equal((await EmergencyAlert.findById(s.alert._id)).status, 'expired');
    assert.equal(await DisplayContent.countDocuments({ emergencyAlert: s.alert._id, status: 'active' }), 0);
    assert.equal((await Announcement.findById(alert.announcement)).status, 'expired');

    const f = await feed('em-1');
    assert.equal(f.emergencyOverride, false);
    assert.equal(f.nowPlayingIds.length, 2, 'scheduled + manual content are back');
    assert.ok(f.playlist.some((p) => p.scheduleId === s.schedule._id));
    await new Promise((r) => setTimeout(r, 100));
    assert.ok(s.page1.syncs.length > syncs);
    assert.ok(!s.page1.syncs.at(-1).playlist.some((p) => p.emergencyAlertId === s.alert._id), 'the page’s new playlist has no alert');
  });
});

// ================================================================= cancellation (critical, self-approved)
describe('authorised cancellation', () => {
  it('a CRITICAL alert may be created, self-authorised and published in one step (audited)', async () => {
    const r = await createAlert(u.principal, { title: 'Gas leak', message: 'Evacuate Block B now', severity: 'critical', approveAndPublish: true }).expect(201);
    s.critical = r.body.data;
    assert.equal(s.critical.status, 'active');
    assert.equal(s.critical.selfApproved, true);
    assert.ok(await AuditLog.exists({ action: 'emergency.self_approve', entityId: s.critical._id }));
    assert.equal((await feed('em-2')).emergencyOverride, true);
  });

  it('cancelling needs permission and a reason, and restores the screens', async () => {
    await act(u.staff, s.critical._id, 'cancel', { reason: 'false alarm' }).expect(403);
    await act(u.operator, s.critical._id, 'cancel', {}).expect(400);
    const sock = userSocket(u.viewer);
    await connected(sock);
    const ev = once(sock, 'emergency:cancelled', (p) => p.id === s.critical._id);
    const r = await act(u.operator, s.critical._id, 'cancel', { reason: 'False alarm confirmed by security' }).expect(200);
    assert.equal(r.body.data.status, 'cancelled');
    assert.equal(r.body.data.cancelledBy.name, u.operator.name);
    await ev;
    assert.equal(await DisplayContent.countDocuments({ emergencyAlert: s.critical._id, status: 'active' }), 0);
    const f = await feed('em-2');
    assert.equal(f.emergencyOverride, false);
    assert.ok(f.playlist.some((p) => p.scheduleId === s.schedule._id), 'the schedule is showing again');
    assert.equal(await Job.countDocuments({ ref: `emergency:${s.critical._id}`, status: 'queued' }), 0, 'its expiry job is cancelled');
    await act(u.operator, s.critical._id, 'cancel', { reason: 'again' }).expect(409);
  });
});

// ================================================================= future start, rejection, recovery
describe('scheduled start, rejection and restart recovery', () => {
  it('an alert that starts later only overrides from its start time', async () => {
    const r = await createAlert(u.principal, { title: 'Water cut', message: 'No water 14:00–16:00', severity: 'medium', startAt: inMinutes(20), endAt: inMinutes(40) }).expect(201);
    const p = await act(u.approver, r.body.data._id, 'approve', { publishNow: true }).expect(200);
    assert.equal(p.body.data.status, 'scheduled');
    assert.ok(await Job.exists({ type: 'emergency.activate', ref: `emergency:${r.body.data._id}` }));
    assert.equal((await feed('em-1')).emergencyOverride, false, 'not yet');
    const alert = await EmergencyAlert.findById(r.body.data._id);
    await runDue(plus(alert.startAt, SEC));
    assert.equal((await EmergencyAlert.findById(alert._id)).status, 'active');
    s.medium = alert;
  });

  it('after a restart, the planner expires an alert whose expiry job was lost', async () => {
    await Job.deleteMany({ ref: `emergency:${s.medium._id}` });
    await planAll(plus(s.medium.endAt, MIN));
    assert.equal((await EmergencyAlert.findById(s.medium._id)).status, 'expired');
    assert.equal(await DisplayContent.countDocuments({ emergencyAlert: s.medium._id, status: 'active' }), 0);
  });

  it('a rejected alert needs a reason and can never be published', async () => {
    const r = await createAlert(u.principal, { severity: 'low', title: 'Parking', message: 'Lot C closed' }).expect(201);
    await act(u.approver, r.body.data._id, 'reject', {}).expect(400);
    const rej = await act(u.approver, r.body.data._id, 'reject', { reason: 'Not an emergency — use a normal announcement' }).expect(200);
    assert.equal(rej.body.data.status, 'rejected');
    const p = await act(u.operator, r.body.data._id, 'publish').expect(409);
    assert.equal(p.body.error.code, 'NOT_PUBLISHABLE');
  });
});

// ================================================================= history and dashboard
describe('emergency history and audit', () => {
  it('lists alerts with filters and shows each alert’s full history and deliveries', async () => {
    const all = await request(server).get('/api/emergency').set(bearer(u.operator)).expect(200);
    assert.ok(all.body.data.length >= 4);
    const crit = await request(server).get('/api/emergency').query({ severity: 'critical' }).set(bearer(u.operator)).expect(200);
    assert.ok(crit.body.data.every((a) => a.severity === 'critical'));
    const d = await request(server).get(`/api/emergency/${s.alert._id}`).set(bearer(u.principal)).expect(200);
    assert.deepEqual(d.body.data.events.map((e) => e.action).filter((a) => a !== 'delivery'), ['created', 'approved', 'published', 'expired']);
    assert.equal(d.body.data.deliveries.length, 2);
    const dash = await request(server).get('/api/emergency/dashboard').set(bearer(u.operator)).expect(200);
    assert.equal(dash.body.data.live.length, 0);
    for (const action of ['emergency.create', 'emergency.approve', 'emergency.publish', 'emergency.expire', 'emergency.cancel', 'emergency.reject']) {
      assert.ok(await AuditLog.exists({ action }), `${action} is audited`);
    }
  });
});
