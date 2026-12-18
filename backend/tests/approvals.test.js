import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { Announcement, ApprovalLog, AuditLog, Campus, Department, Notification, Screen } from '../src/models/index.js';
import { toZonedInputValue } from '../src/utils/datetime.js';
import { bearer, createUser, startDb, stopDb } from './helpers/testUtils.js';

let app;
const u = {};
let screenId;
const TZ = 'Asia/Kolkata';
const inHours = (h) => toZonedInputValue(new Date(Date.now() + h * 3600e3), TZ);

before(async () => {
  await startDb();
  app = createApp();
  const campus = await Campus.create({ name: 'Main', code: 'MAIN' });
  const cse = await Department.create({ name: 'CSE', code: 'CSE', campus: campus._id });
  screenId = String(
    (await Screen.create({ name: 'CSE LED', code: 'CSE-1', campus: campus._id, departments: [cse._id], isDemo: true, dimensions: { widthPx: 256, heightPx: 64 } }))._id,
  );
  u.principal = await createUser({ role: 'principal', email: 'principal@t.local', name: 'Dr Principal' });
  u.principal2 = await createUser({ role: 'principal', email: 'vice@t.local', name: 'Vice Principal' });
  u.admin = await createUser({ role: 'super_admin', email: 'admin@t.local' });
  u.adminApprover = await createUser({ role: 'super_admin', email: 'approver@t.local', canApproveAnnouncements: true });
  u.staff = await createUser({ role: 'staff', email: 'staff@t.local', name: 'Staff Member', department: cse._id });
  u.staff2 = await createUser({ role: 'staff', email: 'staff2@t.local', department: cse._id });
  u.operator = await createUser({ role: 'led_operator', email: 'operator@t.local' });
  u.viewer = await createUser({ role: 'viewer', email: 'viewer@t.local' });
});
after(stopDb);

let seq = 0;
/** Create and submit an announcement through the real API; returns the pending announcement. */
async function makePending(author = u.staff, over = {}) {
  seq += 1;
  const body = {
    title: `Approval test ${seq}`,
    content: { text: `Message number ${seq}` },
    category: 'examination',
    priority: 'normal',
    targetScreens: [screenId],
    startAt: inHours(1),
    endAt: inHours(72),
    ...over,
  };
  const created = await request(app).post('/api/announcements').set(bearer(author)).send(body).expect(201);
  const sub = await request(app).post(`/api/announcements/${created.body.data._id}/submit`).set(bearer(author)).expect(200);
  assert.equal(sub.body.data.status, 'pending');
  return sub.body.data;
}

const approve = (user, id, body = {}) => request(app).post(`/api/approvals/${id}/approve`).set(bearer(user)).send(body);
const reject = (user, id, body) => request(app).post(`/api/approvals/${id}/reject`).set(bearer(user)).send(body);

// ---------------------------------------------------------------------------------------------
describe('unauthorized users cannot access approval endpoints', () => {
  let pendingId;
  before(async () => {
    pendingId = (await makePending())._id;
  });

  const endpoints = (id) => [
    ['get', '/api/approvals/summary'],
    ['get', '/api/approvals/pending'],
    ['get', '/api/approvals/history'],
    ['get', `/api/approvals/${id}`],
    ['post', `/api/approvals/${id}/approve`, {}],
    ['post', `/api/approvals/${id}/reject`, { reason: 'Not allowed to do this' }],
  ];

  it('no token → 401 on every endpoint', async () => {
    for (const [m, path, body] of endpoints(pendingId)) {
      const req = request(app)[m](path);
      await (body ? req.send(body) : req).expect(401);
    }
  });

  for (const who of ['staff', 'operator', 'viewer', 'admin']) {
    it(`${who} → 403 on every endpoint`, async () => {
      for (const [m, path, body] of endpoints(pendingId)) {
        const req = request(app)[m](path).set(bearer(u[who]));
        const res = await (body ? req.send(body) : req);
        assert.equal(res.status, 403, `${who} ${m} ${path}`);
      }
      const still = await Announcement.findById(pendingId);
      assert.equal(still.status, 'pending');
    });
  }

  it('denied attempts are audited', async () => {
    await new Promise((r) => setTimeout(r, 150));
    assert.ok(await AuditLog.exists({ action: 'access.denied', actor: u.staff._id }));
  });

  it('principal and authorised Super Admin can read the queue', async () => {
    await request(app).get('/api/approvals/pending').set(bearer(u.principal)).expect(200);
    await request(app).get('/api/approvals/pending').set(bearer(u.adminApprover)).expect(200);
  });
});

// ---------------------------------------------------------------------------------------------
describe('principal approves an announcement', () => {
  let pending;
  let res;
  before(async () => {
    pending = await makePending();
    res = await approve(u.principal, pending._id, { comment: 'Looks good — <b>approved</b>' });
  });

  it('returns 200 with status APPROVED and the reviewer recorded', () => {
    assert.equal(res.status, 200, JSON.stringify(res.body));
    const a = res.body.data.announcement;
    assert.equal(a.status, 'approved');
    assert.equal(a.approvedBy.email, 'principal@t.local');
    assert.ok(a.approvedAt);
    assert.equal(a.approvalComment, 'Looks good — approved'); // sanitised
    assert.equal(a.actions.canEdit, false);
    assert.equal(res.body.data.log.action, 'approved');
  });

  it('writes a complete approval log entry', async () => {
    const log = await ApprovalLog.findOne({ announcement: pending._id, action: 'approved' });
    assert.ok(log);
    assert.equal(String(log.submittedBy), String(u.staff._id));
    assert.equal(String(log.reviewedBy), String(u.principal._id)); // alias of actor
    assert.equal(log.actorRole, 'principal');
    assert.equal(log.fromStatus, 'pending');
    assert.equal(log.toStatus, 'approved');
    assert.equal(log.announcementTitle, pending.title);
    assert.ok(log.createdAt instanceof Date);
  });

  it('notifies the author and the LED operators', async () => {
    assert.ok(await Notification.exists({ recipient: u.staff._id, type: 'announcement_approved', entityId: pending._id }));
    assert.ok(await Notification.exists({ recipient: u.operator._id, type: 'announcement_ready_to_publish', entityId: pending._id }));
  });

  it('audits the decision', async () => {
    assert.ok(await AuditLog.exists({ action: 'announcement.approve', entityId: pending._id, actor: u.principal._id }));
  });

  it('cannot be approved or rejected twice (409 NOT_PENDING)', async () => {
    const again = await approve(u.principal2, pending._id).expect(409);
    assert.equal(again.body.error.code, 'NOT_PENDING');
    await reject(u.principal2, pending._id, { reason: 'Changed my mind' }).expect(409);
  });

  it('an LED operator can now see it (approved content)', async () => {
    await request(app).get(`/api/announcements/${pending._id}`).set(bearer(u.operator)).expect(200);
  });
});

// ---------------------------------------------------------------------------------------------
describe('principal rejects an announcement', () => {
  let pending;
  before(async () => {
    pending = await makePending();
  });

  it('requires a meaningful reason', async () => {
    const r1 = await reject(u.principal, pending._id, {}).expect(400);
    assert.equal(r1.body.error.details[0].field, 'reason');
    await reject(u.principal, pending._id, { reason: 'no' }).expect(400);
    await reject(u.principal, pending._id, { reason: '   <i></i>  ' }).expect(400);
    await reject(u.principal, pending._id, { reason: 'Valid reason', status: 'approved' }).expect(400);
    assert.equal((await Announcement.findById(pending._id)).status, 'pending');
  });

  it('rejects with a reason, logs it and notifies the author', async () => {
    const res = await reject(u.principal, pending._id, { reason: 'Please add the exam hall numbers' }).expect(200);
    assert.equal(res.body.data.announcement.status, 'rejected');
    assert.equal(res.body.data.announcement.rejectionReason, 'Please add the exam hall numbers');
    assert.equal(res.body.data.announcement.rejectedBy.email, 'principal@t.local');

    const log = await ApprovalLog.findOne({ announcement: pending._id, action: 'rejected' });
    assert.equal(log.reason, 'Please add the exam hall numbers');
    assert.equal(log.fromStatus, 'pending');
    assert.equal(log.toStatus, 'rejected');
    assert.equal(String(log.submittedBy), String(u.staff._id));

    const n = await Notification.findOne({ recipient: u.staff._id, type: 'announcement_rejected', entityId: pending._id });
    assert.match(n.message, /exam hall numbers/);
  });

  it('rejected content can never be published (model refuses it)', async () => {
    const doc = await Announcement.findById(pending._id);
    doc.status = 'published';
    await assert.rejects(() => doc.save(), /must be approved before it can be published/);
  });

  it('author fixes it (back to draft) and resubmits; the log says "resubmitted"', async () => {
    await request(app).put(`/api/announcements/${pending._id}`).set(bearer(u.staff)).send({ content: { text: 'Halls: A1–A4' } }).expect(200);
    const sub = await request(app).post(`/api/announcements/${pending._id}/submit`).set(bearer(u.staff)).expect(200);
    assert.equal(sub.body.data.status, 'pending');
    assert.ok(await ApprovalLog.exists({ announcement: pending._id, action: 'resubmitted' }));
    await approve(u.principal, pending._id).expect(200);
  });
});

// ---------------------------------------------------------------------------------------------
describe('self-approval and role rules', () => {
  it('staff attempts to approve SOMEONE ELSE\'s announcement → 403', async () => {
    const p = await makePending(u.staff2);
    const res = await approve(u.staff, p._id).expect(403);
    assert.equal(res.body.error.code, 'FORBIDDEN');
  });

  it('staff attempts to approve THEIR OWN announcement → 403 and it stays pending', async () => {
    const p = await makePending(u.staff);
    await approve(u.staff, p._id).expect(403);
    await reject(u.staff, p._id, { reason: 'Self rejection attempt' }).expect(403);
    assert.equal((await Announcement.findById(p._id)).status, 'pending');
  });

  it('an authorised Super Admin cannot approve their own announcement', async () => {
    const p = await makePending(u.adminApprover);
    const res = await approve(u.adminApprover, p._id).expect(403);
    assert.equal(res.body.error.code, 'SELF_APPROVAL_FORBIDDEN');
    const detail = await request(app).get(`/api/approvals/${p._id}`).set(bearer(u.adminApprover)).expect(200);
    assert.equal(detail.body.data.reviewBlockedReason.code, 'SELF_APPROVAL_FORBIDDEN');
    await approve(u.principal, p._id).expect(200); // someone else can
  });

  it('an authorised Super Admin can approve others\' announcements', async () => {
    const p = await makePending();
    const res = await approve(u.adminApprover, p._id).expect(200);
    assert.equal(res.body.data.announcement.approvedBy.email, 'approver@t.local');
  });

  it('a Principal may authorise their OWN emergency alert (logged as emergency_authorized)', async () => {
    const p = await makePending(u.principal, { category: 'emergency', title: 'Evacuate Block C', content: { text: 'Fire drill now' } });
    const res = await approve(u.principal, p._id).expect(200);
    assert.equal(res.body.data.log.action, 'emergency_authorized');
    const doc = await Announcement.findById(p._id);
    assert.equal(String(doc.emergencyAuthorizedBy), String(u.principal._id));
    assert.ok(await ApprovalLog.exists({ announcement: p._id, action: 'emergency_authorized' }));
  });

  it('a Principal cannot approve their own NON-emergency announcement', async () => {
    // Principal can only create emergency alerts, so craft one directly in the DB.
    const doc = await Announcement.create({
      title: 'Principal general notice', content: { text: 'x' }, category: 'general', createdBy: u.principal._id,
      status: 'pending', submittedAt: new Date(), targetScreens: [screenId], startAt: new Date(), endAt: new Date(Date.now() + 864e5),
    });
    const res = await approve(u.principal, doc._id).expect(403);
    assert.equal(res.body.error.code, 'SELF_APPROVAL_FORBIDDEN');
  });

  it('drafts, unknown ids and malformed ids are refused', async () => {
    const draft = (await request(app).post('/api/announcements').set(bearer(u.staff)).send({ title: 'Still a draft', content: { text: 'x' }, category: 'general' })).body.data;
    const r = await approve(u.principal, draft._id).expect(409);
    assert.equal(r.body.error.code, 'NOT_PENDING');
    await approve(u.principal, '000000000000000000000000').expect(404);
    await approve(u.principal, 'nope').expect(400);
  });

  it('a pending announcement whose window has ended cannot be approved', async () => {
    const doc = await Announcement.create({
      title: 'Too late', content: { text: 'x' }, createdBy: u.staff._id, status: 'pending', submittedAt: new Date(),
      targetScreens: [screenId], startAt: new Date(Date.now() - 2 * 864e5), endAt: new Date(Date.now() - 1000),
    });
    const res = await approve(u.principal, doc._id).expect(409);
    assert.ok(['NOT_PENDING', 'EXPIRED'].includes(res.body.error.code));
    assert.equal((await Announcement.findById(doc._id)).status, 'expired');
  });
});

// ---------------------------------------------------------------------------------------------
describe('review page, queue and dashboard', () => {
  it('review detail has everything the Principal needs', async () => {
    const p = await makePending();
    const res = await request(app).get(`/api/approvals/${p._id}`).set(bearer(u.principal)).expect(200);
    const { announcement: a, approvalHistory, reviewBlockedReason } = res.body.data;
    assert.equal(a.content.text, p.content.text);
    assert.equal(a.targetScreens[0].code, 'CSE-1');
    assert.equal(a.targetScreens[0].dimensions.heightPx, 64);
    assert.ok(a.startAt && a.endAt);
    assert.equal(a.createdBy.email, 'staff@t.local');
    assert.equal(a.actions.canApprove, true);
    assert.equal(reviewBlockedReason, null);
    assert.equal(approvalHistory[0].action, 'submitted');
    assert.equal(approvalHistory[0].submittedBy.name, 'Staff Member');
  });

  it('pending queue: only pending, oldest submission first, filters work', async () => {
    const res = await request(app).get('/api/approvals/pending?limit=50').set(bearer(u.principal)).expect(200);
    assert.ok(res.body.data.length > 0);
    assert.ok(res.body.data.every((a) => a.status === 'pending'));
    const times = res.body.data.map((a) => a.submittedAt);
    assert.deepEqual([...times].sort(), times);
    await request(app).get('/api/approvals/pending?sort=random').set(bearer(u.principal)).expect(400);
  });

  it('priority sort puts emergencies first, and the emergency filter works', async () => {
    await makePending(u.principal2, { category: 'emergency', title: 'Gas leak lab 3', content: { text: 'Avoid lab 3' } });
    await makePending(u.staff, { priority: 'high', title: 'High priority exam change', content: { text: 'Exam moved' } });
    const res = await request(app).get('/api/approvals/pending?sort=priority&limit=50').set(bearer(u.principal)).expect(200);
    assert.equal(res.body.data[0].isEmergency, true);
    const firstNonEmergency = res.body.data.find((a) => !a.isEmergency);
    assert.equal(firstNonEmergency.priority, 'high');
    const em = await request(app).get('/api/approvals/pending?emergency=true').set(bearer(u.principal)).expect(200);
    assert.ok(em.body.data.length >= 1 && em.body.data.every((a) => a.isEmergency));
  });

  it('dashboard summary counts and lists', async () => {
    const res = await request(app).get('/api/approvals/summary').set(bearer(u.principal)).expect(200);
    const d = res.body.data;
    assert.equal(d.counts.pending, await Announcement.countDocuments({ status: 'pending' }));
    assert.equal(d.counts.rejected, await Announcement.countDocuments({ status: 'rejected' }));
    assert.ok(d.counts.approvedTotal >= 4);
    assert.ok(d.counts.emergencyPending >= 1);
    assert.ok(d.counts.highPriorityPending >= 1);
    assert.ok(d.recentlySubmitted.length >= 1);
    assert.ok(d.emergencies.every((a) => a.isEmergency));
    assert.ok(d.myRecentDecisions.length >= 1);
    assert.ok(d.today.approved >= 1);
  });
});

// ---------------------------------------------------------------------------------------------
describe('approval history is recorded and cannot be modified', () => {
  it('history lists approvals and rejections with who submitted and who reviewed', async () => {
    const res = await request(app).get('/api/approvals/history?limit=50').set(bearer(u.principal)).expect(200);
    const rejected = res.body.data.find((e) => e.action === 'rejected');
    assert.ok(rejected);
    assert.equal(rejected.reviewedBy.name, 'Dr Principal');
    assert.equal(rejected.submittedBy.name, 'Staff Member');
    assert.equal(rejected.fromStatus, 'pending');
    assert.equal(rejected.toStatus, 'rejected');
    assert.ok(rejected.reason.length >= 5);
    assert.ok(rejected.at);
  });

  it('filters by action, reviewer and title', async () => {
    const r = await request(app).get('/api/approvals/history?action=rejected&limit=50').set(bearer(u.principal)).expect(200);
    assert.ok(r.body.data.every((e) => e.action === 'rejected'));
    const mine = await request(app).get('/api/approvals/history?mine=true&limit=50').set(bearer(u.adminApprover)).expect(200);
    assert.ok(mine.body.data.length >= 1 && mine.body.data.every((e) => e.reviewedBy?.name && e.reviewedBy._id === String(u.adminApprover._id)));
    const s = await request(app).get('/api/approvals/history?search=Evacuate').set(bearer(u.principal)).expect(200);
    assert.ok(s.body.data.length >= 1);
    await request(app).get('/api/approvals/history?action=deleted').set(bearer(u.principal)).expect(400);
  });

  it('log entries cannot be updated or deleted, even directly through the model', async () => {
    const log = await ApprovalLog.findOne({ action: 'rejected' });
    await assert.rejects(() => ApprovalLog.updateOne({ _id: log._id }, { reason: 'tampered' }), /append-only/);
    await assert.rejects(() => ApprovalLog.deleteMany({}), /append-only/);
    await assert.rejects(() => ApprovalLog.findOneAndUpdate({ _id: log._id }, { action: 'approved' }), /append-only/);
    log.reason = 'tampered';
    await assert.rejects(() => log.save(), /append-only/);
    assert.notEqual((await ApprovalLog.findById(log._id)).reason, 'tampered');
  });

  it('there is no API to modify or delete history', async () => {
    const log = await ApprovalLog.findOne();
    await request(app).put(`/api/approvals/history/${log._id}`).set(bearer(u.adminApprover)).send({ reason: 'x' }).expect(404);
    await request(app).delete(`/api/approvals/history/${log._id}`).set(bearer(u.adminApprover)).expect(404);
    await request(app).delete('/api/approvals/history').set(bearer(u.adminApprover)).expect(404);
  });
});

// ---------------------------------------------------------------------------------------------
describe('notifications', () => {
  it('Principal is notified of new pending approvals; unauthorised Super Admin is not', async () => {
    const p = await makePending();
    const recipients = (await Notification.find({ entityId: p._id, type: 'announcement_submitted' })).map((n) => String(n.recipient));
    for (const who of ['principal', 'principal2', 'adminApprover']) assert.ok(recipients.includes(String(u[who]._id)), who);
    for (const who of ['admin', 'staff', 'operator']) assert.ok(!recipients.includes(String(u[who]._id)), who);
  });

  it('notification history: own only, unread count, mark read, mark all read', async () => {
    const list = await request(app).get('/api/notifications?limit=50').set(bearer(u.staff)).expect(200);
    const types = list.body.data.map((n) => n.type);
    assert.ok(types.includes('announcement_approved') && types.includes('announcement_rejected'));
    assert.ok(list.body.meta.unreadCount >= 2);

    const first = list.body.data[0];
    await request(app).post(`/api/notifications/${first._id}/read`).set(bearer(u.staff)).expect(200);
    const count = await request(app).get('/api/notifications/unread-count').set(bearer(u.staff)).expect(200);
    assert.equal(count.body.data.unread, list.body.meta.unreadCount - 1);

    // Cannot touch someone else's notification
    await request(app).post(`/api/notifications/${first._id}/read`).set(bearer(u.staff2)).expect(404);
    const principalsN = await Notification.findOne({ recipient: u.principal._id });
    await request(app).post(`/api/notifications/${principalsN._id}/read`).set(bearer(u.staff)).expect(404);

    await request(app).post('/api/notifications/read-all').set(bearer(u.staff)).expect(200);
    const after = await request(app).get('/api/notifications?unread=true').set(bearer(u.staff)).expect(200);
    assert.equal(after.body.data.length, 0);
    await request(app).get('/api/notifications').expect(401);
  });
});

// ---------------------------------------------------------------------------------------------
describe('Super Admin approval authorisation (user management)', () => {
  it('another Super Admin can grant it; it applies immediately', async () => {
    const target = await createUser({ role: 'super_admin', email: 'grant-me@t.local' });
    const before = await request(app).get('/api/auth/profile').set(bearer(target)).expect(200);
    assert.ok(!before.body.data.permissions.includes('announcements:approve'));
    await request(app).put(`/api/users/${target._id}`).set(bearer(u.admin)).send({ canApproveAnnouncements: true }).expect(200);
    const after = await request(app).get('/api/auth/profile').set(bearer(target)).expect(200);
    assert.ok(after.body.data.permissions.includes('announcements:approve'));
    assert.equal(after.body.data.canApproveAnnouncements, true);
    assert.ok(await AuditLog.exists({ action: 'user.approval_authorisation', entityId: target._id }));
  });

  it('cannot grant it to yourself or to non-admin roles', async () => {
    const self = await request(app).put(`/api/users/${u.admin._id}`).set(bearer(u.admin)).send({ canApproveAnnouncements: true }).expect(403);
    assert.equal(self.body.error.code, 'CANNOT_CHANGE_OWN_APPROVAL');
    await request(app).put(`/api/users/${u.staff2._id}`).set(bearer(u.admin)).send({ canApproveAnnouncements: true }).expect(400);
  });
});
