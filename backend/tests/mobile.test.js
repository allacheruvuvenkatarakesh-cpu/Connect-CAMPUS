import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import http from 'node:http';
import { after, before, describe, it } from 'node:test';
import ece from 'http_ece';
import request from 'supertest';
import webpush from 'web-push';

// Phase 10 — mobile API, notification center, device registration and push notifications over
// HTTP + in-memory MongoDB. Pushes go to a LOCAL fake push service that decrypts them like a
// phone would. Requirement names refer to the Phase 10 test list. No physical phone is involved.

const { createApp } = await import('../src/app.js');
const { Announcement, AuditLog, Campus, Department, EmergencyAlert, Gateway, Notification, PushDevice, Screen } = await import('../src/models/index.js');
const { runDue } = await import('../src/jobs/scheduleWorker.js');
const push = await import('../src/services/pushService.js');
const { WebPushProvider } = await import('../src/services/pushProvider.js');
const { bearer, createUser, startDb, stopDb } = await import('./helpers/testUtils.js');

let server;
let pushServer;
let pushBase;
const inbox = []; // what the fake push service received
const u = {};
const d = {};
const api = (user) => ({
  get: (p) => request(server).get(`/api${p}`).set(bearer(user)),
  post: (p, b = {}) => request(server).post(`/api${p}`).set(bearer(user)).send(b),
  put: (p, b = {}) => request(server).put(`/api${p}`).set(bearer(user)).send(b),
  del: (p, b = {}) => request(server).delete(`/api${p}`).set(bearer(user)).send(b),
});
function phone(name) {
  const ecdh = crypto.createECDH('prime256v1');
  ecdh.generateKeys();
  const auth = crypto.randomBytes(16);
  return { ecdh, auth, subscription: { endpoint: `${pushBase}/push/${name}`, keys: { p256dh: ecdh.getPublicKey().toString('base64url'), auth: auth.toString('base64url') } } };
}
const readPush = (p, msg) => JSON.parse(ece.decrypt(msg.body, { version: 'aes128gcm', privateKey: p.ecdh, authSecret: p.auth }).toString());
const inboxFor = (name) => inbox.filter((m) => m.path === `/push/${name}`);
let seq = 0;
const published = (over = {}) => {
  seq += 1;
  return Announcement.create({
    title: `Mobile test ${seq}`,
    content: { text: `Notice text ${seq}` },
    category: 'general',
    createdBy: u.staff._id,
    department: d.cse._id,
    status: 'published',
    approvedBy: u.principal._id,
    approvedAt: new Date(),
    publishedAt: new Date(Date.now() - seq * 1000),
    targetScreens: [d.screen._id],
    startAt: new Date(Date.now() - 3600e3),
    endAt: new Date(Date.now() + 48 * 3600e3),
    ...over,
  });
};

before(async () => {
  await startDb();
  pushServer = http.createServer((rq, rs) => {
    const chunks = [];
    rq.on('data', (c) => chunks.push(c));
    rq.on('end', () => {
      inbox.push({ path: rq.url, headers: rq.headers, body: Buffer.concat(chunks) });
      rs.statusCode = rq.url.includes('expired') ? 410 : 201;
      rs.end();
    });
  });
  await new Promise((r) => pushServer.listen(0, '127.0.0.1', r));
  pushBase = `http://127.0.0.1:${pushServer.address().port}`;
  const keys = webpush.generateVAPIDKeys();
  push.setPushProvider(new WebPushProvider({ vapidPublicKey: keys.publicKey, vapidPrivateKey: keys.privateKey, vapidSubject: 'mailto:it@college.example' }));

  server = http.createServer(createApp());
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const campus = await Campus.create({ name: 'Mobile College', code: 'MOB' });
  d.cse = await Department.create({ name: 'Computer Science', code: 'CSE', campus: campus._id });
  d.ece = await Department.create({ name: 'Electronics', code: 'ECE', campus: campus._id });
  const gw = await Gateway.create({ name: 'Simulated gateway', campus: campus._id, isSimulated: true, type: 'simulated' });
  d.screen = await Screen.create({ name: 'Main gate', code: 'MG', slug: 'mg', campus: campus._id, departments: [d.cse._id, d.ece._id], gateway: gw._id, dimensions: { widthPx: 384, heightPx: 96 } });
  u.admin = await createUser({ role: 'super_admin', email: 'admin@mob.local' });
  u.principal = await createUser({ role: 'principal', email: 'principal@mob.local' });
  u.staff = await createUser({ role: 'staff', email: 'staff@mob.local', department: d.cse._id });
  u.hod = await createUser({ role: 'hod', email: 'hod@mob.local', department: d.cse._id });
  u.hodEce = await createUser({ role: 'hod', email: 'hod.ece@mob.local', department: d.ece._id });
  u.operator = await createUser({ role: 'led_operator', email: 'operator@mob.local' });
  u.student = await createUser({ role: 'student', email: 'student@mob.local', department: d.cse._id });
  u.studentEce = await createUser({ role: 'student', email: 'student.ece@mob.local', department: d.ece._id });
  u.viewer = await createUser({ role: 'viewer', email: 'viewer@mob.local' });
});

after(async () => {
  pushServer?.close();
  await stopDb();
});

describe('unauthorized API requests', () => {
  it('every Phase 10 endpoint needs a session', async () => {
    for (const [m, p] of [['get', '/mobile/dashboard'], ['get', '/mobile/announcements'], ['get', '/notifications/preferences'], ['post', '/notifications/register-device'], ['delete', '/notifications/unregister-device'], ['put', '/notifications/read-all']]) {
      await request(server)[m](`/api${p}`).send({}).expect(401);
    }
  });
  it('validation: unknown fields and bad values are refused', async () => {
    await api(u.student).get('/mobile/announcements?limit=500').expect(400);
    await api(u.student).get('/mobile/announcements?evil=1').expect(400);
    await api(u.student).put('/notifications/preferences', { topics: { hacking: true } }).expect(400);
    await api(u.student).put('/notifications/preferences', { quietHours: { start: '7pm' } }).expect(400);
    await api(u.student).put('/notifications/preferences', { role: 'super_admin' }).expect(400);
    await api(u.student).post('/notifications/register-device', { subscription: { endpoint: 'x' } }).expect(400);
  });
});

describe('role-based screens and the announcement feed', () => {
  it('students see "for me" announcements: audience all/students, own department or untargeted', async () => {
    d.all = await published({ title: 'Holiday on Monday', category: 'holidays' });
    d.students = await published({ title: 'Placement drive', category: 'placements', audience: 'students' });
    d.staffOnly = await published({ title: 'Staff meeting', audience: 'staff' });
    d.eceOnly = await published({ title: 'ECE lab exam', category: 'examination', targetDepartments: [d.ece._id] });
    d.draft = await Announcement.create({ title: 'Draft only', content: { text: 'x' }, category: 'general', createdBy: u.staff._id, department: d.cse._id, status: 'pending' });
    const r = await api(u.student).get('/mobile/announcements').expect(200);
    const titles = r.body.data.map((a) => a.title);
    assert.ok(titles.includes('Holiday on Monday'));
    assert.ok(titles.includes('Placement drive'));
    assert.ok(!titles.includes('Staff meeting'), 'audience staff hidden from students');
    assert.ok(!titles.includes('ECE lab exam'), 'other department hidden in "for me"');
    assert.ok(!titles.includes('Draft only'));
    // "all" scope shows other departments, but never staff-only or unpublished ones.
    const all = (await api(u.student).get('/mobile/announcements?scope=all').expect(200)).body.data.map((a) => a.title);
    assert.ok(all.includes('ECE lab exam'));
    assert.ok(!all.includes('Staff meeting'));
    // A student cannot open a staff-only announcement even by id.
    await api(u.student).get(`/mobile/announcements/${d.staffOnly._id}`).expect(404);
    await api(u.student).get(`/mobile/announcements/${d.draft._id}`).expect(404);
  });

  it('search and filters (category, department) work', async () => {
    const byCat = (await api(u.student).get('/mobile/announcements?category=holidays').expect(200)).body.data;
    assert.ok(byCat.every((a) => a.category === 'holidays') && byCat.length >= 1);
    const byDept = (await api(u.studentEce).get(`/mobile/announcements?department=${d.ece._id}`).expect(200)).body.data;
    assert.ok(byDept.some((a) => a.title === 'ECE lab exam'));
    const found = (await api(u.student).get('/mobile/announcements?search=placement').expect(200)).body.data;
    assert.deepEqual(found.map((a) => a.title), ['Placement drive']);
  });

  it('read/unread and saved, including offline sync replay', async () => {
    await api(u.student).put(`/mobile/announcements/${d.all._id}/state`, { read: true, saved: true }).expect(200);
    const unread = (await api(u.student).get('/mobile/announcements?unread=true').expect(200)).body.data.map((a) => a._id);
    assert.ok(!unread.includes(String(d.all._id)));
    const saved = (await api(u.student).get('/mobile/announcements?saved=true').expect(200)).body.data;
    assert.deepEqual(saved.map((a) => a._id), [String(d.all._id)]);
    const sync = await api(u.student).post('/mobile/announcements/state-sync', { changes: [{ id: String(d.students._id), read: true }, { id: String(d.staffOnly._id), saved: true }] }).expect(200);
    assert.equal(sync.body.data.results[0].ok, true);
    assert.equal(sync.body.data.results[1].ok, false, 'invisible announcements cannot be saved');
    await api(u.student).put(`/mobile/announcements/${d.staffOnly._id}/state`, { saved: true }).expect(404);
  });

  it('dashboard: personal counts, LIVE emergencies and role widgets', async () => {
    const st = (await api(u.student).get('/mobile/dashboard').expect(200)).body.data;
    assert.equal(st.user.role, 'student');
    assert.equal(st.counts.saved, 1);
    assert.ok(st.latest.length >= 2);
    assert.deepEqual(st.widgets, {}, 'students have no management widgets');
    assert.ok(st.servedAt);
    const staff = (await api(u.staff).get('/mobile/dashboard').expect(200)).body.data;
    assert.ok(staff.widgets.mine);
    const hod = (await api(u.hod).get('/mobile/dashboard').expect(200)).body.data;
    assert.equal(hod.widgets.department.pending, 1);
    const pr = (await api(u.principal).get('/mobile/dashboard').expect(200)).body.data;
    assert.ok(pr.widgets.approvals.pending >= 1);
    const op = (await api(u.operator).get('/mobile/dashboard').expect(200)).body.data;
    assert.equal(op.widgets.led.simulatorMode, true);
  });

  it('HOD reviews own-department submissions (read-only) and sees delivery status; not other departments', async () => {
    const list = (await api(u.hod).get('/announcements?department=mine&status=pending').expect(200)).body.data;
    assert.deepEqual(list.map((a) => a.title), ['Draft only']);
    assert.equal(list[0].actions.canApprove, false);
    await api(u.hod).post(`/approvals/${d.draft._id}/approve`, {}).expect(403);
    await api(u.hodEce).get(`/mobile/announcements/${d.draft._id}`).expect(404);
    const det = (await api(u.hod).get(`/mobile/announcements/${d.all._id}`).expect(200)).body.data;
    assert.ok(det.delivery, 'HOD of the department sees delivery status');
    assert.equal(det.delivery.physicalDisplayConfirmed, false);
    const stu = (await api(u.student).get(`/mobile/announcements/${d.all._id}`).expect(200)).body.data;
    assert.equal(stu.delivery, null, 'students do not see delivery status');
  });

  it('Telugu and English: both versions are returned for the app to choose', async () => {
    const te = await published({ title: 'Sports day', languageVersions: { en: { title: 'Sports day', text: 'On Friday' }, te: { title: 'క్రీడా దినోత్సవం', text: 'శుక్రవారం' } }, primaryLanguage: 'both' });
    const r = (await api(u.student).get(`/mobile/announcements/${te._id}`).expect(200)).body.data;
    assert.equal(r.te.title, 'క్రీడా దినోత్సవం');
    assert.equal(r.en.title, 'Sports day');
    const list = (await api(u.student).get('/mobile/announcements?search=క్రీడా').expect(200)).body.data;
    assert.equal(list[0]._id, String(te._id));
  });
});

describe('push notification registration, targeting and delivery', () => {
  it('registration: multiple devices, own list, no subscription leak', async () => {
    d.phoneA = phone('student-phone');
    d.phoneB = phone('student-tablet');
    await api(u.student).post('/notifications/register-device', { subscription: d.phoneA.subscription, language: 'en' }).expect(201);
    await api(u.student).post('/notifications/register-device', { subscription: d.phoneB.subscription }).expect(201);
    await api(u.student).post('/notifications/register-device', { subscription: d.phoneA.subscription }).expect(200); // refresh
    const list = (await api(u.student).get('/notifications/devices').expect(200)).body.data;
    assert.equal(list.length, 2);
    assert.ok(!JSON.stringify(list).includes('student-phone'));
    const raw = await PushDevice.findOne({ user: u.student._id }).lean();
    assert.equal(raw.subscription, undefined, 'subscription is select:false');
    d.phoneEce = phone('ece-phone');
    await api(u.studentEce).post('/notifications/register-device', { subscription: d.phoneEce.subscription }).expect(201);
    d.staffPhone = phone('staff-phone');
    await api(u.staff).post('/notifications/register-device', { subscription: d.staffPhone.subscription }).expect(201);
    d.expired = phone('expired-phone');
    await api(u.hod).post('/notifications/register-device', { subscription: d.expired.subscription }).expect(201);
  });

  it('invalid device tokens: foreign push hosts refused; an expired subscription is removed on first send', async () => {
    await api(u.student).post('/notifications/register-device', { subscription: { ...phone('x').subscription, endpoint: 'https://evil.example/p' } }).expect(400);
    await api(u.student).del('/notifications/unregister-device', { endpoint: d.staffPhone.subscription.endpoint }).expect(404); // not theirs
  });

  it('targeting: publishing a students-only CSE announcement notifies exactly the CSE students (in-app + push)', async () => {
    const ann = await Announcement.create({
      title: 'CSE internal exam schedule',
      content: { text: 'Internal exams start on 22 Dec' },
      category: 'examination',
      audience: 'students',
      targetDepartments: [d.cse._id],
      createdBy: u.staff._id,
      department: d.cse._id,
      status: 'approved',
      approvedBy: u.principal._id,
      approvedAt: new Date(),
      targetScreens: [d.screen._id],
      startAt: new Date(Date.now() - 60e3),
      endAt: new Date(Date.now() + 48 * 3600e3),
    });
    inbox.length = 0;
    await api(u.operator).post('/led/jobs', { announcementId: String(ann._id), screenIds: [String(d.screen._id)] }).expect(201);
    await runDue(new Date()); // broadcast job
    await runDue(new Date()); // push delivery job
    const notes = await Notification.find({ type: 'announcement_new', entityId: ann._id }).lean();
    assert.deepEqual(notes.map((n) => String(n.recipient)).sort(), [String(u.student._id)]);
    assert.equal(notes[0].push.status, 'sent');
    assert.equal(notes[0].push.accepted, 2, 'both student devices');
    assert.equal(inboxFor('ece-phone').length, 0);
    assert.equal(inboxFor('staff-phone').length, 0, 'the author/staff are not in this audience');
    const msg = readPush(d.phoneA, inboxFor('student-phone')[0]);
    assert.equal(msg.title, 'CSE internal exam schedule');
    assert.equal(msg.topic, 'examination');
    assert.equal(msg.emergency, false);
    // Duplicate prevention: publishing again / re-running jobs sends nothing new.
    await api(u.operator).post('/led/jobs', { announcementId: String(ann._id), screenIds: [String(d.screen._id)] });
    await runDue(new Date());
    assert.equal(await Notification.countDocuments({ type: 'announcement_new', entityId: ann._id }), 1);
    assert.equal(inboxFor('student-phone').length, 1);
  });

  it('preferences: switching a topic off stops pushes but keeps notification history; emergency cannot be switched off', async () => {
    await api(u.student).put('/notifications/preferences', { topics: { emergency: false } }).expect(400);
    const p = await api(u.student).put('/notifications/preferences', { topics: { placements: false }, language: 'te' }).expect(200);
    assert.equal(p.body.data.preferences.topics.placements, false);
    assert.equal(p.body.data.language, 'te');
    assert.ok(await AuditLog.findOne({ action: 'notification.preferences.update' }));
    const ann = await published({ title: 'Infosys placement drive', category: 'placements', audience: 'students', status: 'published' });
    await push.broadcastAnnouncement(ann._id);
    await runDue(new Date());
    const n = await Notification.findOne({ recipient: u.student._id, entityId: ann._id }).lean();
    assert.equal(n.push.status, 'skipped_preference');
    assert.ok(n, 'still in the notification center');
  });

  it('approval results reach the author as a generic push (no draft content)', async () => {
    const ann = await Announcement.create({ title: 'Confidential staff bonus', content: { text: 'x' }, category: 'general', createdBy: u.staff._id, department: d.cse._id, status: 'pending', submittedAt: new Date(), targetScreens: [d.screen._id], startAt: new Date(Date.now() + 3600e3), endAt: new Date(Date.now() + 48 * 3600e3) });
    inbox.length = 0;
    await api(u.principal).post(`/approvals/${ann._id}/reject`, { reason: 'Numbers are wrong' }).expect(200);
    await runDue(new Date());
    const msg = readPush(d.staffPhone, inboxFor('staff-phone')[0]);
    assert.ok(!JSON.stringify(msg).includes('bonus'));
    assert.ok(!JSON.stringify(msg).includes('Numbers'));
  });

  it('emergency notification behaviour: everyone, urgent, never re-announced after it ends', async () => {
    inbox.length = 0;
    const alert = await EmergencyAlert.create({ title: 'Evacuate Block A', message: 'Fire alarm in Block A. Use the east stairs.', severity: 'critical', targetScreens: [d.screen._id], startAt: new Date(Date.now() - 60e3), endAt: new Date(Date.now() + 30 * 60e3), status: 'active', createdBy: u.principal._id });
    await push.broadcastEmergency(alert._id);
    await runDue(new Date());
    assert.equal(await Notification.countDocuments({ type: 'emergency_alert', entityId: alert._id }), await (await import('../src/models/index.js')).User.countDocuments({ isActive: true }));
    const m = inboxFor('student-phone').at(-1);
    assert.equal(m.headers.urgency, 'high');
    assert.ok(Number(m.headers.ttl) <= 30 * 60);
    assert.equal(readPush(d.phoneA, m).emergency, true);
    // The dashboard shows it as LIVE (from the database, not a cache).
    const dash = (await api(u.student).get('/mobile/dashboard').expect(200)).body.data;
    assert.equal(dash.emergencies[0].title, 'Evacuate Block A');
    assert.equal(dash.emergencies[0].live, true);
    // Ended alert: a retried broadcast does nothing; the dashboard no longer lists it.
    await EmergencyAlert.updateOne({ _id: alert._id }, { $set: { status: 'expired', endAt: new Date(Date.now() - 1000) } });
    const r = await push.broadcastEmergency(alert._id);
    assert.ok(r.skipped);
    assert.equal((await api(u.student).get('/mobile/dashboard').expect(200)).body.data.emergencies.length, 0);
  });

  it('expired push subscriptions are deleted; logout removes the device', async () => {
    const ann = await published({ title: 'Staff circular', audience: 'staff', category: 'general' });
    await push.broadcastAnnouncement(ann._id);
    await runDue(new Date());
    assert.equal(await PushDevice.countDocuments({ user: u.hod._id }), 0, '410 Gone → removed');
    await api(u.student).del('/notifications/unregister-device', { endpoint: d.phoneB.subscription.endpoint }).expect(200);
    assert.equal(await PushDevice.countDocuments({ user: u.student._id }), 1);
  });

  it('notification center: history, filters, mark read (PUT), read-all', async () => {
    const list = (await api(u.student).get('/notifications?topic=emergency').expect(200)).body;
    assert.ok(list.data.every((n) => n.topic === 'emergency'));
    const id = list.data[0]._id;
    await api(u.student).put(`/notifications/${id}/read`).expect(200);
    await api(u.staff).put(`/notifications/${id}/read`).expect(404); // not theirs
    await api(u.student).put('/notifications/read-all').expect(200);
    assert.equal((await api(u.student).get('/notifications/unread-count').expect(200)).body.data.unread, 0);
  });

  it('test push and push config', async () => {
    const cfg = (await api(u.student).get('/notifications/push-config').expect(200)).body.data;
    assert.equal(cfg.enabled, true);
    assert.ok(cfg.vapidPublicKey);
    const t = (await api(u.student).post('/notifications/test-push').expect(200)).body.data;
    assert.equal(t.push.status, 'sent');
    await api(u.viewer).post('/notifications/test-push').expect(409); // no devices
  });

  it('revoking sessions stops pushes to old devices', async () => {
    await api(u.student).post('/auth/logout-all').expect(200);
    const n = await Notification.create({ recipient: u.student._id, type: 'system', title: 't', topic: 'important', push: { status: 'pending' } });
    await push.deliverPushes([n._id]);
    assert.equal((await Notification.findById(n._id).lean()).push.status, 'no_devices');
  });
});
