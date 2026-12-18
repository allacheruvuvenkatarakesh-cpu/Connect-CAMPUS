import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import { io as connect } from 'socket.io-client';
import request from 'supertest';

// Phase 6 — automatic scheduling, end to end: real HTTP + real Socket.IO + in-memory MongoDB.
// The background worker is driven with a CHOSEN CLOCK (runDue(now)), so "tomorrow 09:00" is
// tested instantly and deterministically. The worker's own timer is disabled in tests.
process.env.UPLOAD_DIR = await fs.mkdtemp(path.join(os.tmpdir(), 'scl-sched-'));

const { createApp } = await import('../src/app.js');
const { Announcement, Campus, Department, DisplayContent, Gateway, Job, Notification, PublishingLog, Schedule, ScheduleRun, Screen } = await import('../src/models/index.js');
const { planAll, queue, runDue } = await import('../src/jobs/scheduleWorker.js');
const { activateOccurrence } = await import('../src/services/schedulerService.js');
const { signAccessToken } = await import('../src/services/tokenService.js');
const { closeSocket } = await import('../src/socket/index.js');
const { initRealtime } = await import('../src/socket/realtime.js');
const { bearer, createUser, startDb, stopDb } = await import('./helpers/testUtils.js');
const { SEC, at, day, plus } = await import('./helpers/phase6.js');
const { weekdayOf } = await import('../src/services/schedulePolicy.js');

let server;
let url;
const u = {};
const s = {};
const sockets = [];

const track = (sock) => (sockets.push(sock), sock);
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
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const connected = (sock) => (sock.connected ? Promise.resolve() : once(sock, 'connect'));

let seq = 0;
async function approved(over = {}) {
  seq += 1;
  return Announcement.create({
    title: `Scheduled notice ${seq}`,
    content: { text: `Scheduled message ${seq}` },
    category: 'general',
    createdBy: u.staff._id,
    status: 'approved',
    approvedBy: u.principal._id,
    approvedAt: new Date(),
    targetScreens: [s.a._id, s.b._id],
    startAt: new Date(Date.now() - 3600e3),
    endAt: new Date(Date.now() + 25 * 86_400_000),
    ...over,
  });
}
const createSchedule = (user, body) => request(server).post('/api/schedules').set(bearer(user)).send(body);
const body = (ann, over = {}) => ({ announcementId: String(ann._id), screenIds: [String(s.a._id), String(s.b._id)], startTime: '09:00', endTime: '10:00', ...over });
const run = (scheduleId, key) => ScheduleRun.findOne({ schedule: scheduleId, occurrenceKey: key }).sort({ revision: -1 }).lean();
async function cancelAllLive() {
  for (const x of await Schedule.find({ status: { $in: ['scheduled', 'active'] } })) {
    await request(server).delete(`/api/schedules/${x._id}`).set(bearer(u.operator)).send({ reason: 'test cleanup' });
  }
}

before(async () => {
  await startDb();
  server = http.createServer(createApp());
  initRealtime(server);
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  url = `http://127.0.0.1:${server.address().port}`;

  const campus = await Campus.create({ name: 'Sched College', code: 'SC' });
  const cse = await Department.create({ name: 'CSE', code: 'CSE', campus: campus._id });
  const simGw = await Gateway.create({ name: 'Simulated gateway', campus: campus._id, isSimulated: true, type: 'simulated' });
  const sim = (code, slug) => Screen.create({ name: `${code} LED`, code, slug, campus: campus._id, departments: [cse._id], gateway: simGw._id, dimensions: { widthPx: 384, heightPx: 96 } });
  s.a = await sim('SCH-A', 'sch-a');
  s.b = await sim('SCH-B', 'sch-b');
  s.c = await sim('SCH-C', 'sch-c'); // not an approved target of the default announcements

  u.admin = await createUser({ role: 'super_admin', email: 'admin@s.local' });
  u.principal = await createUser({ role: 'principal', email: 'principal@s.local' });
  u.staff = await createUser({ role: 'staff', email: 'staff@s.local', department: cse._id, campus: campus._id });
  u.staff2 = await createUser({ role: 'staff', email: 'staff2@s.local', department: cse._id, campus: campus._id });
  u.operator = await createUser({ role: 'led_operator', email: 'operator@s.local' });
  u.viewer = await createUser({ role: 'viewer', email: 'viewer@s.local' });

  s.pageA = openDisplay('sch-a');
  s.pageB = openDisplay('sch-b');
  await Promise.all([connected(s.pageA), connected(s.pageB)]);
});

after(async () => {
  for (const sock of sockets) sock.disconnect();
  await closeSocket();
  await stopDb();
  await fs.rm(process.env.UPLOAD_DIR, { recursive: true, force: true });
});

// ================================================================= 1–2 activation and expiry
describe('1. scheduled activation and 2. automatic expiry', () => {
  let ann;
  let sched;
  const d = day(1);

  it('creating a schedule queues persistent activate/expire jobs and marks the announcement scheduled', async () => {
    ann = await approved();
    const r = await createSchedule(u.operator, body(ann, { startDate: d, endDate: d })).expect(201);
    sched = r.body.data;
    assert.equal(sched.status, 'scheduled');
    assert.equal(new Date(sched.nextOccurrence.start).toISOString(), at(d, '09:00').toISOString());
    const jobs = await Job.find({ ref: `schedule:${sched._id}` }).lean();
    assert.deepEqual(jobs.map((j) => j.type).sort(), ['schedule.activate', 'schedule.expire']);
    assert.equal((await Announcement.findById(ann._id)).status, 'scheduled');
  });

  it('nothing happens before the start time', async () => {
    await runDue(at(d, '08:59'));
    assert.equal((await run(sched._id, d)).status, 'pending');
    assert.equal(await DisplayContent.countDocuments({ schedule: sched._id }), 0);
  });

  it('at the start time the worker publishes to every screen; states come from the display acks', async () => {
    const sock = userSocket(u.operator);
    await connected(sock);
    const event = once(sock, 'schedule:activated', (p) => p.scheduleId === sched._id);
    await runDue(plus(at(d, '09:00'), SEC));
    const ev = await event;
    assert.equal(ev.deliveries.length, 2);
    const r = await run(sched._id, d);
    assert.equal(r.status, 'active');
    assert.equal(r.activatedLate, false);
    const logs = await PublishingLog.find({ schedule: sched._id }).lean();
    assert.equal(logs.length, 2);
    for (const log of logs) {
      assert.equal(log.trigger, 'schedule');
      assert.equal(log.initiatedBy, null, 'started by the scheduler');
      assert.equal(log.state, 'display_confirmed');
      assert.equal(log.isSimulated, true, 'never reported as a physical update');
    }
    const content = await DisplayContent.find({ schedule: sched._id, status: 'active' }).lean();
    assert.equal(content.length, 2);
    assert.equal(content[0].source, 'schedule');
    assert.equal(new Date(content[0].startAt).toISOString(), at(d, '09:00').toISOString());
    assert.equal(new Date(content[0].endAt).toISOString(), at(d, '10:00').toISOString());
    assert.ok(s.pageA.received.some((i) => i.scheduleId === sched._id && i.source === 'schedule' && i.tier === 2));
    assert.equal((await Announcement.findById(ann._id)).status, 'published');
    assert.equal((await Schedule.findById(sched._id)).status, 'active');
  });

  it('at the end time the content expires, display pages re-sync and the one-off schedule completes', async () => {
    const sock = userSocket(u.operator);
    await connected(sock);
    const event = once(sock, 'schedule:expired', (p) => p.scheduleId === sched._id);
    const syncsBefore = s.pageA.syncs.length;
    await runDue(plus(at(d, '10:00'), SEC));
    await event;
    assert.equal(await DisplayContent.countDocuments({ schedule: sched._id, status: 'active' }), 0);
    assert.equal(await DisplayContent.countDocuments({ schedule: sched._id, status: 'expired' }), 2);
    assert.equal((await run(sched._id, d)).status, 'expired');
    const after = await Schedule.findById(sched._id);
    assert.equal(after.status, 'completed');
    assert.equal(after.isActive, false);
    await wait(100);
    assert.ok(s.pageA.syncs.length > syncsBefore, 'display page received a new playlist');
  });
});

// ================================================================= 3. daily recurrence
describe('3. daily recurrence', () => {
  it('activates and expires once per day, then completes', async () => {
    const ann = await approved();
    const r = await createSchedule(u.operator, body(ann, { startDate: day(1), endDate: day(3), startTime: '11:00', endTime: '12:00', recurrence: { type: 'daily' } })).expect(201);
    const id = r.body.data._id;
    for (const n of [1, 2, 3]) {
      await runDue(plus(at(day(n), '11:00'), SEC));
      assert.equal((await run(id, day(n))).status, 'active', `day ${n} active`);
      assert.equal(await DisplayContent.countDocuments({ schedule: id, status: 'active' }), 2);
      await runDue(plus(at(day(n), '12:00'), SEC));
      assert.equal((await run(id, day(n))).status, 'expired', `day ${n} expired`);
      assert.equal(await DisplayContent.countDocuments({ schedule: id, status: 'active' }), 0);
    }
    const runs = await ScheduleRun.find({ schedule: id }).sort({ start: 1 }).lean();
    assert.deepEqual(runs.map((x) => x.occurrenceKey), [day(1), day(2), day(3)]);
    assert.equal((await Schedule.findById(id)).status, 'completed');
    const detail = await request(server).get(`/api/schedules/${id}`).set(bearer(u.operator)).expect(200);
    assert.equal(detail.body.data.runs.length, 3, 'schedule history lists every occurrence');
  });
});

// ================================================================= 4. weekly recurrence
describe('4. weekly recurrence', () => {
  it('runs only on the chosen weekday, two weeks in a row', async () => {
    const ann = await approved();
    const target = weekdayOf(day(2));
    const r = await createSchedule(u.operator, body(ann, { startDate: day(1), endDate: day(14), startTime: '13:00', endTime: '14:00', recurrence: { type: 'weekly', daysOfWeek: [target] } })).expect(201);
    const id = r.body.data._id;
    assert.equal(r.body.data.nextOccurrence.key, day(2));

    const cal = await request(server).get('/api/schedules/calendar').query({ from: day(1), to: day(14) }).set(bearer(u.operator)).expect(200);
    const mine = cal.body.data.events.filter((e) => e.scheduleId === id);
    assert.deepEqual(mine.map((e) => new Date(e.start).toISOString()), [at(day(2), '13:00').toISOString(), at(day(9), '13:00').toISOString()]);

    await runDue(plus(at(day(1), '13:00'), SEC)); // not that weekday
    assert.equal(await ScheduleRun.countDocuments({ schedule: id, status: { $ne: 'pending' } }), 0);
    await runDue(plus(at(day(2), '13:00'), SEC));
    assert.equal((await run(id, day(2))).status, 'active');
    await runDue(plus(at(day(2), '14:00'), SEC));
    assert.equal((await Schedule.findById(id)).nextOccurrence.key, day(9), 'next week is planned');
    await runDue(plus(at(day(9), '13:00'), SEC));
    assert.equal((await run(id, day(9))).status, 'active');
    await runDue(plus(at(day(9), '14:00'), SEC));
    assert.equal((await Schedule.findById(id)).status, 'completed');
  });
});

// ================================================================= 5. cancellation (+ editing)
describe('5. schedule cancellation and editing', () => {
  it('cancelling removes the live content, cancels queued jobs and keeps the history', async () => {
    const ann = await approved();
    const r = await createSchedule(u.operator, body(ann, { startDate: day(4), endDate: day(6), startTime: '09:00', endTime: '10:00', recurrence: { type: 'daily' } })).expect(201);
    const id = r.body.data._id;
    await runDue(plus(at(day(4), '09:00'), SEC));
    assert.equal(await DisplayContent.countDocuments({ schedule: id, status: 'active' }), 2);

    await request(server).delete(`/api/schedules/${id}`).set(bearer(u.staff)).send({ reason: 'nope' }).expect(403);
    const c = await request(server).delete(`/api/schedules/${id}`).set(bearer(u.operator)).send({ reason: 'Event postponed' }).expect(200);
    assert.equal(c.body.data.status, 'cancelled');
    assert.equal(c.body.data.cancelReason, 'Event postponed');
    assert.equal(await DisplayContent.countDocuments({ schedule: id, status: 'active' }), 0);
    assert.equal(await Job.countDocuments({ ref: `schedule:${id}`, status: 'queued' }), 0);

    await runDue(plus(at(day(5), '09:00'), SEC)); // the next day: nothing may happen
    assert.equal(await run(id, day(5)), null);
    const detail = await request(server).get(`/api/schedules/${id}`).set(bearer(u.operator)).expect(200);
    assert.equal(detail.body.data.changes.at(-1).action, 'cancelled');
    assert.equal(detail.body.data.runs[0].status, 'cancelled');
    await request(server).delete(`/api/schedules/${id}`).set(bearer(u.operator)).send({}).expect(409);
  });

  it('editing creates a new revision: old jobs never fire, the new time does', async () => {
    const ann = await approved();
    const r = await createSchedule(u.operator, body(ann, { startDate: day(7), endDate: day(7) })).expect(201);
    const id = r.body.data._id;
    const e = await request(server).put(`/api/schedules/${id}`).set(bearer(u.operator)).send({ startTime: '15:00', endTime: '16:00' }).expect(200);
    assert.equal(e.body.data.revision, 2);
    assert.equal(await Job.countDocuments({ ref: `schedule:${id}`, uniqueKey: /:r1:/, status: 'queued' }), 0);
    assert.equal(await Job.countDocuments({ ref: `schedule:${id}`, uniqueKey: /:r2:/, status: 'queued' }), 2);
    await runDue(plus(at(day(7), '09:00'), SEC));
    assert.equal((await run(id, day(7))).status, 'pending', 'the old 09:00 time does nothing');
    await runDue(plus(at(day(7), '15:00'), SEC));
    assert.equal((await run(id, day(7))).status, 'active');
    await cancelAllLive();
  });
});

// ================================================================= validation, conflicts, authorization
describe('rules: approval, approved window, conflicts and permissions', () => {
  it('only approved announcements, approved screens and the approved window', async () => {
    const pending = await approved({ status: 'pending', approvedAt: null, approvedBy: null });
    await createSchedule(u.operator, body(pending, { startDate: day(8), endDate: day(8) })).expect(409);
    const ann = await approved({ endAt: at(day(8), '23:00') });
    const out = await createSchedule(u.operator, body(ann, { startDate: day(8), endDate: day(9), recurrence: { type: 'daily' } })).expect(400);
    assert.equal(out.body.error.code, 'OUTSIDE_APPROVED_WINDOW');
    const notTarget = await createSchedule(u.operator, body(ann, { startDate: day(8), endDate: day(8), screenIds: [String(s.c._id)] })).expect(409);
    assert.equal(notTarget.body.error.code, 'SCREEN_NOT_APPROVED');
    const past = await createSchedule(u.operator, body(ann, { startDate: day(-2), endDate: day(-2) })).expect(400);
    assert.equal(past.body.error.code, 'SCHEDULE_IN_PAST');
    const shape = await createSchedule(u.operator, body(ann, { startDate: day(8), endDate: day(8), recurrence: { type: 'weekly', daysOfWeek: [] } })).expect(400);
    assert.equal(shape.body.error.details[0].field, 'recurrence.daysOfWeek');
  });

  it('prevents conflicting schedules on the same screen unless both use the priority rule', async () => {
    const a1 = await approved();
    const a2 = await approved();
    const first = await createSchedule(u.operator, body(a1, { startDate: day(10), endDate: day(10) })).expect(201);
    const clash = await createSchedule(u.operator, body(a2, { startDate: day(10), endDate: day(10), startTime: '09:30', endTime: '10:30' })).expect(409);
    assert.equal(clash.body.error.code, 'SCHEDULE_CONFLICT');
    assert.equal(clash.body.error.details[0].scheduleId, first.body.data._id);
    // sharing even one screen is still a conflict
    await createSchedule(u.operator, body(a2, { startDate: day(10), endDate: day(10), startTime: '09:30', endTime: '10:30', screenIds: [String(s.a._id)], conflictPolicy: 'exclusive' })).expect(409);
    // priority rule on both sides, different priorities → allowed
    await request(server).put(`/api/schedules/${first.body.data._id}`).set(bearer(u.operator)).send({ conflictPolicy: 'priority', priority: 80 }).expect(200);
    await createSchedule(u.operator, body(a2, { startDate: day(10), endDate: day(10), startTime: '09:30', endTime: '10:30', conflictPolicy: 'priority', priority: 30 })).expect(201);
    // preview reports conflicts without saving
    const pv = await request(server).post('/api/schedules/preview').set(bearer(u.operator)).send(body(a2, { startDate: day(10), endDate: day(10) })).expect(200);
    assert.ok(pv.body.data.conflicts.length >= 1);
    await cancelAllLive();
  });

  it('role-based access', async () => {
    const ann = await approved();
    await createSchedule(u.staff, body(ann, { startDate: day(11), endDate: day(11) })).expect(403);
    await createSchedule(u.principal, body(ann, { startDate: day(11), endDate: day(11) })).expect(403);
    await request(server).get('/api/schedules').set(bearer(u.viewer)).expect(403);
    await request(server).post('/api/schedules').send(body(ann, { startDate: day(11), endDate: day(11) })).expect(401);
    const mine = await createSchedule(u.operator, body(ann, { startDate: day(11), endDate: day(11) })).expect(201);
    const asStaff = await request(server).get('/api/schedules').set(bearer(u.staff)).expect(200);
    assert.ok(asStaff.body.data.some((x) => x._id === mine.body.data._id), 'staff see schedules of their own announcements');
    const asOther = await request(server).get('/api/schedules').set(bearer(u.staff2)).expect(200);
    assert.equal(asOther.body.data.length, 0, 'but not other people’s');
    await request(server).get(`/api/schedules/${mine.body.data._id}`).set(bearer(u.staff2)).expect(404);
    await cancelAllLive();
  });
});

// ================================================================= 9. duplicate job prevention
describe('9. duplicate job prevention and idempotent publishing', () => {
  it('re-planning never duplicates jobs, and a double activation publishes once', async () => {
    const ann = await approved();
    const r = await createSchedule(u.operator, body(ann, { startDate: day(12), endDate: day(12) })).expect(201);
    const id = r.body.data._id;
    const jobsBefore = await Job.countDocuments({ ref: `schedule:${id}` });
    await planAll(new Date());
    await planAll(new Date());
    assert.equal(await Job.countDocuments({ ref: `schedule:${id}` }), jobsBefore);

    const payload = { scheduleId: id, revision: 1, occurrenceKey: day(12) };
    const now = plus(at(day(12), '09:00'), SEC);
    const results = await Promise.all([activateOccurrence(payload, now), activateOccurrence(payload, now), activateOccurrence(payload, now)]);
    assert.equal(results.filter((x) => x.activated).length, 1);
    assert.equal(results.filter((x) => x.skipped === 'duplicate').length, 2);
    assert.equal(await PublishingLog.countDocuments({ schedule: id }), 2, 'one delivery per screen');
    assert.equal(await DisplayContent.countDocuments({ schedule: id, status: 'active' }), 2);

    await runDue(now); // the queued activation job itself now finds the occurrence already active
    assert.equal(await PublishingLog.countDocuments({ schedule: id }), 2);
    const job = await queue.findByKey(`sched:${id}:r1:${day(12)}:activate`);
    assert.equal(job.status, 'completed');
    assert.equal(job.result.skipped, 'duplicate');
    await cancelAllLive();
  });
});

// ================================================================= 10. server restart recovery
describe('10. server restart recovery', () => {
  it('a job left "running" by a crashed process is picked up again and run once', async () => {
    const ann = await approved();
    const r = await createSchedule(u.operator, body(ann, { startDate: day(13), endDate: day(13) })).expect(201);
    const id = r.body.data._id;
    const key = `sched:${id}:r1:${day(13)}:activate`;
    const start = at(day(13), '09:00');
    // The old process claimed the job and died (its lease ran out a second ago).
    await Job.updateOne({ uniqueKey: key }, { $set: { status: 'running', lockedBy: 'old-process', lockedUntil: plus(start, SEC), attempts: 1 } });
    await runDue(plus(start, 2 * SEC), { id: 'new-process' });
    const job = await Job.findOne({ uniqueKey: key }).lean();
    assert.equal(job.status, 'completed');
    assert.equal(job.attempts, 2);
    assert.equal((await run(id, day(13))).status, 'active');
    assert.equal(await PublishingLog.countDocuments({ schedule: id }), 2);
    await cancelAllLive();
  });

  it('an occurrence that is still running when the server comes back is activated late', async () => {
    const ann = await approved();
    const r = await createSchedule(u.operator, body(ann, { startDate: day(14), endDate: day(14) })).expect(201);
    await runDue(plus(at(day(14), '09:40'), 0)); // server was down from 09:00 to 09:40
    const rr = await run(r.body.data._id, day(14));
    assert.equal(rr.status, 'active');
    assert.equal(rr.activatedLate, true);
    await cancelAllLive();
  });

  it('an occurrence whose whole window passed while down is recorded as missed (not shown late)', async () => {
    const ann = await approved();
    const r = await createSchedule(u.operator, body(ann, { startDate: day(15), endDate: day(16), recurrence: { type: 'daily' } })).expect(201);
    const id = r.body.data._id;
    await Job.deleteMany({ ref: `schedule:${id}` }); // even the queue was lost
    await planAll(plus(at(day(15), '12:00'), 0)); // start-up planning after the outage
    assert.equal((await run(id, day(15))).status, 'missed');
    assert.equal(await PublishingLog.countDocuments({ schedule: id }), 0, 'nothing published for a window that is over');
    assert.equal((await Schedule.findById(id)).nextOccurrence.key, day(16), 'the next occurrence is planned again');
    await runDue(plus(at(day(16), '09:00'), SEC));
    assert.equal((await run(id, day(16))).status, 'active');
    await cancelAllLive();
  });
});

// ================================================================= 11. offline gateway recovery
describe('11. gateway offline handling and recovery', () => {
  it('fails honestly while the gateway is offline, notifies, and re-delivers when it reconnects', async () => {
    const reg = await request(server).post('/api/gateways').set(bearer(u.admin)).send({ name: 'Block B Pi' }).expect(201);
    const gw = reg.body.data.gateway;
    const apiKey = reg.body.data.apiKey;
    const hw = await Screen.create({
      name: 'Physical board', code: 'SCH-HW', slug: 'sch-hw', campus: (await Campus.findOne())._id, integrationMode: 'hardware', gateway: gw._id,
      dimensions: { widthPx: 384, heightPx: 96 }, controller: { brand: 'other', protocol: 'unknown', connectionType: 'lan' },
    });
    const ann = await approved({ targetScreens: [hw._id] });
    // One-off window that is live right now, so the re-delivery happens inside it.
    const { liveWindowBody } = await import('./helpers/phase6.js');
    const r = await createSchedule(u.operator, { announcementId: String(ann._id), screenIds: [String(hw._id)], ...liveWindowBody(50) }).expect(201);
    const id = r.body.data._id;

    await runDue(new Date());
    const failedRun = await ScheduleRun.findOne({ schedule: id }).lean();
    assert.equal(failedRun.status, 'failed');
    assert.equal(failedRun.errorCode, 'DELIVERY_FAILED');
    const log = await PublishingLog.findOne({ schedule: id }).lean();
    assert.equal(log.state, 'failed');
    assert.equal(log.errorCode, 'GATEWAY_OFFLINE');
    assert.ok(await Notification.exists({ recipient: u.operator._id, type: 'schedule_failed' }), 'operators are told');
    assert.ok(await Job.exists({ type: 'delivery.retry', status: 'queued' }), 'an automatic retry is queued');
    assert.equal(await DisplayContent.countDocuments({ schedule: id, status: 'active' }), 1, 'content stays scheduled for recovery');

    // The gateway comes back online and acknowledges.
    const gsock = track(connect(`${url}/gateway`, { auth: { gatewayId: String(gw._id), apiKey }, transports: ['websocket'], reconnection: false, forceNew: true }));
    gsock.on('gateway:publish', (_job, ack) => ack({ received: true }));
    await connected(gsock);
    let job = null;
    for (let i = 0; i < 40 && !job; i += 1) {
      job = await Job.findOne({ type: 'gateway.redeliver' }).lean();
      if (!job) await wait(50);
    }
    assert.ok(job, 'reconnecting queued a re-delivery job');
    await runDue(new Date());
    const logs = await PublishingLog.find({ schedule: id }).sort({ createdAt: 1 }).lean();
    assert.equal(logs.length, 2);
    assert.equal(logs[1].state, 'gateway_received', 'only what the gateway confirmed — not "displayed"');
    assert.equal(logs[1].isSimulated, false);
    assert.equal((await ScheduleRun.findOne({ schedule: id }).lean()).status, 'active', 'the run is marked recovered');
    gsock.disconnect();
    await cancelAllLive();
  });
});

// ================================================================= dashboard
describe('schedule dashboard', () => {
  it('lists upcoming, active, expired and failed (an occurrence whose announcement was rejected fails)', async () => {
    const { liveWindowBody } = await import('./helpers/phase6.js');
    const ann = await approved();
    const r = await createSchedule(u.operator, { announcementId: String(ann._id), screenIds: [String(s.a._id)], ...liveWindowBody(30) }).expect(201);
    await Announcement.updateOne({ _id: ann._id }, { $set: { status: 'rejected', rejectionReason: 'Withdrawn by the Principal' } });
    await runDue(new Date());
    const failedRun = await ScheduleRun.findOne({ schedule: r.body.data._id }).lean();
    assert.equal(failedRun.status, 'failed');
    assert.equal(failedRun.errorCode, 'REJECTED_NOT_PUBLISHABLE');
    assert.equal(await DisplayContent.countDocuments({ schedule: r.body.data._id }), 0, 'nothing unapproved reaches a screen');

    const d = (await request(server).get('/api/schedules/dashboard').set(bearer(u.operator)).expect(200)).body.data;
    assert.ok(d.counts.failed30d >= 1);
    assert.ok(d.failed.some((x) => x.schedule === r.body.data._id));
    assert.ok(d.expired.length >= 1);
    assert.ok(d.queue.completed >= 1);
    const failed = await request(server).get('/api/schedules').query({ view: 'failed' }).set(bearer(u.operator)).expect(200);
    assert.ok(failed.body.data.some((x) => x._id === r.body.data._id));
    await cancelAllLive();
  });
});
