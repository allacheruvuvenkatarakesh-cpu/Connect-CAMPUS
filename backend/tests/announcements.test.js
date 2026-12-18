import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { Announcement, ApprovalLog, AuditLog, Campus, Department, Notification, Screen } from '../src/models/index.js';
import { expireDueAnnouncements } from '../src/services/announcementService.js';
import { toZonedInputValue } from '../src/utils/datetime.js';
import { bearer, createUser, startDb, stopDb } from './helpers/testUtils.js';

let app;
const u = {};
const s = {};
const TZ = 'Asia/Kolkata';
const inHours = (h) => toZonedInputValue(new Date(Date.now() + h * 3600e3), TZ);
// Phase 4: approved/scheduled/published announcements must carry a recorded approval.
const approval = () => ({ approvedBy: u.principal._id, approvedAt: new Date(Date.now() - 3 * 864e5) });

before(async () => {
  await startDb();
  app = createApp();
  const campus = await Campus.create({ name: 'Main', code: 'MAIN' });
  const cse = await Department.create({ name: 'CSE', code: 'CSE', campus: campus._id });
  const ece = await Department.create({ name: 'ECE', code: 'ECE', campus: campus._id });
  const screen = (code, departments) =>
    Screen.create({ name: `${code} LED`, code, campus: campus._id, departments, isDemo: true, dimensions: { widthPx: 256, heightPx: 64 } });
  s.cse = await screen('CSE-1', [cse._id]);
  s.ece = await screen('ECE-1', [ece._id]);
  s.shared = await screen('AUDI', [cse._id, ece._id]);

  u.admin = await createUser({ role: 'super_admin', email: 'admin@t.local' });
  u.principal = await createUser({ role: 'principal', email: 'principal@t.local' });
  u.staff = await createUser({ role: 'staff', email: 'staff@t.local', department: cse._id, campus: campus._id });
  u.staff2 = await createUser({ role: 'staff', email: 'staff2@t.local', department: cse._id });
  u.staffEce = await createUser({ role: 'staff', email: 'ece@t.local', department: ece._id });
  u.operator = await createUser({ role: 'led_operator', email: 'operator@t.local' });
  u.viewer = await createUser({ role: 'viewer', email: 'viewer@t.local' });
});
after(stopDb);

let seq = 0;
const valid = (over = {}) => {
  seq += 1;
  return {
    title: `Mid-semester exams ${seq}`,
    content: { text: `Exams begin Monday at 9:30 AM in Block A (${seq})` },
    category: 'examination',
    priority: 'high',
    contentType: 'scrolling_text',
    targetScreens: [String(s.cse._id)],
    startAt: inHours(1),
    endAt: inHours(48),
    displaySettings: { textColor: '#FFD400', backgroundColor: '#000000', fontSizePx: 40, durationSeconds: 20, scrollSpeed: 6 },
    ...over,
  };
};
const create = (user, body) => request(app).post('/api/announcements').set(bearer(user)).send(body);

describe('create announcement', () => {
  it('staff creates a draft (201) with timezone-correct dates and audit entry', async () => {
    const body = valid({ startAt: '2030-01-15T09:00', endAt: '2030-01-16T18:00' });
    const res = await create(u.staff, body).expect(201);
    const a = res.body.data;
    assert.equal(a.status, 'draft');
    assert.equal(a.createdBy.email, 'staff@t.local');
    assert.equal(a.startAt, '2030-01-15T03:30:00.000Z'); // 09:00 IST
    assert.equal(a.timezone, 'Asia/Kolkata');
    assert.equal(a.displaySettings.animation, 'scroll_left');
    assert.equal(a.targetScreens[0].code, 'CSE-1');
    assert.deepEqual(
      { canEdit: a.actions.canEdit, canDelete: a.actions.canDelete, canSubmit: a.actions.canSubmit },
      { canEdit: true, canDelete: true, canSubmit: true },
    );
    assert.ok(!('contentHash' in a));
    assert.equal(await AuditLog.countDocuments({ action: 'announcement.create', entityId: a._id }), 1);
  });

  it('saves an incomplete draft (no screens or dates yet)', async () => {
    const res = await create(u.staff, { title: 'Holiday notice', content: { text: 'College closed Friday' }, category: 'holidays' }).expect(201);
    assert.equal(res.body.data.startAt, null);
    assert.deepEqual(res.body.data.targetScreens, []);
  });

  it('static text gets no scrolling animation', async () => {
    const res = await create(u.staff, valid({ contentType: 'static_text', displaySettings: { animation: 'scroll_left' } })).expect(201);
    assert.equal(res.body.data.displaySettings.animation, 'none');
  });

  it('strips HTML from title and message', async () => {
    const res = await create(u.staff, valid({ title: '<b>Placement</b> drive <script>x</script>', content: { text: '<i>Infosys</i> on campus' } })).expect(201);
    assert.equal(res.body.data.title, 'Placement drive x');
    assert.equal(res.body.data.content.text, 'Infosys on campus');
  });

  it('viewer and LED operator cannot create', async () => {
    await create(u.viewer, valid()).expect(403);
    await create(u.operator, valid()).expect(403);
  });

  it('staff cannot create emergency alerts; principal can (priority forced to emergency)', async () => {
    const r1 = await create(u.staff, valid({ category: 'emergency' })).expect(403);
    assert.equal(r1.body.error.code, 'EMERGENCY_NOT_ALLOWED');
    const r2 = await create(u.principal, valid({ category: 'emergency', priority: 'low' })).expect(201);
    assert.equal(r2.body.data.priority, 'emergency');
    assert.equal(r2.body.data.isEmergency, true);
    const r3 = await create(u.principal, valid({ category: 'general' })).expect(403);
    assert.equal(r3.body.error.code, 'FORBIDDEN');
  });

  it('staff can only target screens assigned to their department', async () => {
    const r = await create(u.staff, valid({ targetScreens: [String(s.ece._id)] })).expect(403);
    assert.equal(r.body.error.code, 'SCREEN_NOT_ASSIGNABLE');
    await create(u.staff, valid({ targetScreens: [String(s.shared._id)] })).expect(201);
    await create(u.admin, valid({ targetScreens: [String(s.ece._id)] })).expect(201);
  });

  it('rejects a duplicate announcement from the same author', async () => {
    const body = valid();
    await create(u.staff, body).expect(201);
    const dup = await create(u.staff, { ...body, title: body.title.toUpperCase() }).expect(409);
    assert.equal(dup.body.error.code, 'DUPLICATE_ANNOUNCEMENT');
  });
});

describe('invalid announcement data', () => {
  const cases = [
    ['missing title', (b) => delete b.title, 'title'],
    ['short title', (b) => (b.title = 'Hi'), 'title'],
    ['empty message', (b) => (b.content = { text: '   ' }), 'content.text'],
    ['bad category', (b) => (b.category = 'party'), 'category'],
    ['bad colour', (b) => (b.displaySettings.textColor = 'yellow'), 'displaySettings.textColor'],
    ['font too large', (b) => (b.displaySettings.fontSizePx = 900), 'displaySettings.fontSizePx'],
    ['duration too short', (b) => (b.displaySettings.durationSeconds = 1), 'displaySettings.durationSeconds'],
    ['image content without an uploaded file', (b) => (b.contentType = 'image'), 'content.media'],
    ['unknown content type', (b) => (b.contentType = 'hologram'), 'contentType'],
    ['bad date format', (b) => (b.startAt = '10/12/2026'), 'startAt'],
    ['impossible date', (b) => (b.startAt = '2030-02-31T10:00'), 'startAt'],
    ['end before start', (b) => (b.endAt = b.startAt) , 'endAt'],
    ['unknown screen id', (b) => (b.targetScreens = ['000000000000000000000000']), 'targetScreens'],
    ['malformed screen id', (b) => (b.targetScreens = ['abc']), 'targetScreens.0'],
    ['status injection', (b) => (b.status = 'approved'), null],
    ['createdBy injection', (b) => (b.createdBy = String(u.admin._id)), null],
  ];
  for (const [name, mutate, field] of cases) {
    it(`400 for ${name}`, async () => {
      const body = valid();
      mutate(body);
      const res = await create(u.staff, body).expect(400);
      assert.ok(['VALIDATION_ERROR'].includes(res.body.error.code), res.body.error.code);
      if (field) assert.ok(res.body.error.details.some((d) => d.field === field), JSON.stringify(res.body.error.details));
    });
  }

  it('strips $operators from bodies instead of passing them to MongoDB', async () => {
    const res = await create(u.staff, { ...valid(), title: { $gt: '' } }).expect(400);
    assert.equal(res.body.error.code, 'VALIDATION_ERROR');
  });
});

describe('update and delete drafts', () => {
  let draft;
  before(async () => {
    draft = (await create(u.staff, valid())).body.data;
  });

  it('owner updates own draft; revision and editor recorded', async () => {
    const res = await request(app)
      .put(`/api/announcements/${draft._id}`)
      .set(bearer(u.staff))
      .send({ title: 'Updated exam notice', displaySettings: { fontSizePx: 32 } })
      .expect(200);
    assert.equal(res.body.data.title, 'Updated exam notice');
    assert.equal(res.body.data.displaySettings.fontSizePx, 32);
    assert.equal(res.body.data.displaySettings.textColor, '#FFD400'); // merged, not replaced
    assert.equal(res.body.data.revision, 2);
    assert.equal(res.body.data.lastEditedBy.email, 'staff@t.local');
  });

  it('unauthorized update: another staff member cannot see it (404)', async () => {
    await request(app).put(`/api/announcements/${draft._id}`).set(bearer(u.staff2)).send({ title: 'Hijacked title' }).expect(404);
  });

  it('unauthorized update: principal can see it but is not the owner (403 NOT_OWNER)', async () => {
    const r = await request(app).put(`/api/announcements/${draft._id}`).set(bearer(u.principal)).send({ title: 'Principal edit' }).expect(403);
    assert.equal(r.body.error.code, 'NOT_OWNER');
  });

  it('unauthorized update: viewer and operator are blocked by role (403)', async () => {
    await request(app).put(`/api/announcements/${draft._id}`).set(bearer(u.viewer)).send({ title: 'Viewer edit' }).expect(403);
    await request(app).put(`/api/announcements/${draft._id}`).set(bearer(u.operator)).send({ title: 'Operator edit' }).expect(403);
  });

  it('cannot change status or ownership through update', async () => {
    await request(app).put(`/api/announcements/${draft._id}`).set(bearer(u.staff)).send({ status: 'approved' }).expect(400);
    await request(app).put(`/api/announcements/${draft._id}`).set(bearer(u.staff)).send({ createdBy: String(u.staff2._id) }).expect(400);
  });

  it('super admin may edit any draft', async () => {
    await request(app).put(`/api/announcements/${draft._id}`).set(bearer(u.admin)).send({ priority: 'normal' }).expect(200);
  });

  it('unauthorized delete: other staff 404, principal 403, viewer 403', async () => {
    await request(app).delete(`/api/announcements/${draft._id}`).set(bearer(u.staff2)).expect(404);
    await request(app).delete(`/api/announcements/${draft._id}`).set(bearer(u.principal)).expect(403);
    await request(app).delete(`/api/announcements/${draft._id}`).set(bearer(u.viewer)).expect(403);
  });

  it('owner deletes own draft (soft delete)', async () => {
    const d = (await create(u.staff, valid())).body.data;
    await request(app).delete(`/api/announcements/${d._id}`).set(bearer(u.staff)).expect(200);
    await request(app).get(`/api/announcements/${d._id}`).set(bearer(u.staff)).expect(404);
    const raw = await Announcement.findById(d._id).setOptions({ withDeleted: true });
    assert.equal(raw.isDeleted, true);
    assert.equal(String(raw.deletedBy), String(u.staff._id));
  });

  it('returns 400 for malformed ids', async () => {
    await request(app).put('/api/announcements/not-an-id').set(bearer(u.staff)).send({ title: 'Whatever title' }).expect(400);
  });
});

describe('submit for approval', () => {
  it('rejects incomplete drafts with field details', async () => {
    const d = (await create(u.staff, { title: 'Incomplete one', content: { text: 'No screens yet' }, category: 'general' })).body.data;
    const res = await request(app).post(`/api/announcements/${d._id}/submit`).set(bearer(u.staff)).expect(400);
    assert.equal(res.body.error.code, 'SUBMISSION_INCOMPLETE');
    const fields = res.body.error.details.map((x) => x.field);
    for (const f of ['targetScreens', 'startAt', 'endAt']) assert.ok(fields.includes(f), f);
  });

  it('submits a complete draft → PENDING, logs it and notifies approvers', async () => {
    const d = (await create(u.staff, valid())).body.data;
    const res = await request(app).post(`/api/announcements/${d._id}/submit`).set(bearer(u.staff)).expect(200);
    assert.equal(res.body.data.status, 'pending');
    assert.ok(res.body.data.submittedAt);
    assert.equal(res.body.data.actions.canEdit, false);

    const log = await ApprovalLog.findOne({ announcement: d._id });
    assert.equal(log.action, 'submitted');
    assert.equal(log.toStatus, 'pending');
    const notified = await Notification.find({ entityId: d._id }).select('recipient');
    const ids = notified.map((n) => String(n.recipient));
    assert.ok(ids.includes(String(u.principal._id)));
    // Phase 4: a Super Admin is notified only when explicitly authorised to approve.
    assert.ok(!ids.includes(String(u.admin._id)));
    assert.ok(!ids.includes(String(u.staff._id)));

    // Pending cannot be edited, deleted or resubmitted
    const e = await request(app).put(`/api/announcements/${d._id}`).set(bearer(u.staff)).send({ title: 'Too late edit' }).expect(409);
    assert.equal(e.body.error.code, 'NOT_EDITABLE');
    await request(app).delete(`/api/announcements/${d._id}`).set(bearer(u.staff)).expect(409);
    await request(app).post(`/api/announcements/${d._id}/submit`).set(bearer(u.staff)).expect(409);

    // Principal sees it as approvable (approval endpoint arrives in Phase 4)
    const p = await request(app).get(`/api/announcements/${d._id}`).set(bearer(u.principal)).expect(200);
    assert.equal(p.body.data.actions.canApprove, true);
  });

  it('other users cannot submit someone else\'s draft', async () => {
    const d = (await create(u.staff, valid())).body.data;
    await request(app).post(`/api/announcements/${d._id}/submit`).set(bearer(u.staff2)).expect(404);
    await request(app).post(`/api/announcements/${d._id}/submit`).set(bearer(u.viewer)).expect(403);
  });

  it('refuses to submit a draft whose end time has passed', async () => {
    const d = await Announcement.create({
      title: 'Old draft', content: { text: 'Old' }, createdBy: u.staff._id, targetScreens: [s.cse._id],
      startAt: new Date(Date.now() - 48 * 3600e3), endAt: new Date(Date.now() - 3600e3),
    });
    const res = await request(app).post(`/api/announcements/${d._id}/submit`).set(bearer(u.staff)).expect(400);
    assert.ok(res.body.error.details.some((x) => x.field === 'endAt'));
  });

  it('a rejected announcement can be edited (back to draft) and resubmitted', async () => {
    const d = await Announcement.create({
      ...valid(), startAt: new Date(Date.now() + 3600e3), endAt: new Date(Date.now() + 7200e3), targetScreens: [s.cse._id],
      createdBy: u.staff._id, status: 'rejected', rejectionReason: 'Fix the venue',
    });
    const edited = await request(app).put(`/api/announcements/${d._id}`).set(bearer(u.staff)).send({ content: { text: 'Venue: Block B' } }).expect(200);
    assert.equal(edited.body.data.status, 'draft');
    const sub = await request(app).post(`/api/announcements/${d._id}/submit`).set(bearer(u.staff)).expect(200);
    assert.equal(sub.body.data.status, 'pending');
    assert.equal(sub.body.data.rejectionReason, '');
  });
});

describe('listing: visibility, search, filters, sort and pagination', () => {
  before(async () => {
    // Fixed data for deterministic assertions, owned by staffEce.
    const base = { createdBy: u.staffEce._id, content: { text: 'body' }, targetScreens: [s.ece._id] };
    await Announcement.create([
      { ...base, title: 'ECE Placement drive TCS', category: 'placements', status: 'published', ...approval(), publishedAt: new Date(), endAt: new Date(Date.now() + 864e5) },
      { ...base, title: 'ECE Holiday Diwali', category: 'holidays', status: 'approved', ...approval(), endAt: new Date(Date.now() + 864e5) },
      { ...base, title: 'ECE Lab draft', category: 'department_notices', status: 'draft' },
    ]);
  });

  const list = (user, qs = '') => request(app).get(`/api/announcements${qs}`).set(bearer(user)).expect(200);

  it('staff sees own announcements plus published ones only', async () => {
    const res = await list(u.staff, '?limit=50');
    for (const a of res.body.data) {
      assert.ok(a.createdBy.email === 'staff@t.local' || a.status === 'published', `${a.title} (${a.status})`);
    }
    assert.ok(res.body.data.some((a) => a.title === 'ECE Placement drive TCS'));
    assert.ok(!res.body.data.some((a) => a.title === 'ECE Lab draft'));
  });

  it('viewer sees published only; operator sees approved and published; principal sees all', async () => {
    const v = await list(u.viewer, '?limit=50');
    assert.ok(v.body.data.every((a) => a.status === 'published'));
    const o = await list(u.operator, '?limit=50');
    assert.ok(o.body.data.every((a) => ['approved', 'scheduled', 'published'].includes(a.status)));
    assert.ok(o.body.data.some((a) => a.title === 'ECE Holiday Diwali'));
    const p = await list(u.principal, '?search=ECE%20Lab');
    assert.equal(p.body.data[0].title, 'ECE Lab draft');
  });

  it('searches title and message (case-insensitive, regex-safe)', async () => {
    const res = await list(u.principal, '?search=placement%20DRIVE&limit=50');
    assert.ok(res.body.data.some((a) => a.title === 'ECE Placement drive TCS'));
    assert.ok(res.body.data.every((a) => /placement drive/i.test(`${a.title} ${a.content.text}`)));
    await list(u.principal, '?search=(%5B'); // "([" must not crash the regex
  });

  it('filters by category and by one or more statuses', async () => {
    const c = await list(u.principal, '?category=holidays&limit=50');
    assert.ok(c.body.data.length >= 1 && c.body.data.every((a) => a.category === 'holidays'));
    const st = await list(u.principal, '?status=approved,published&limit=50');
    assert.ok(st.body.data.every((a) => ['approved', 'published'].includes(a.status)));
    await request(app).get('/api/announcements?status=bogus').set(bearer(u.principal)).expect(400);
    await request(app).get('/api/announcements?sort=random').set(bearer(u.principal)).expect(400);
  });

  it('sorts by date (newest / oldest)', async () => {
    const newest = (await list(u.principal, '?sort=newest&limit=50')).body.data.map((a) => a.createdAt);
    const oldest = (await list(u.principal, '?sort=oldest&limit=50')).body.data.map((a) => a.createdAt);
    assert.deepEqual([...newest].sort().reverse(), newest);
    assert.deepEqual([...oldest].sort(), oldest);
  });

  it('paginates with consistent meta and no overlap', async () => {
    const p1 = await list(u.principal, '?limit=2&page=1&sort=oldest');
    const p2 = await list(u.principal, '?limit=2&page=2&sort=oldest');
    assert.equal(p1.body.meta.limit, 2);
    assert.equal(p1.body.meta.totalPages, Math.ceil(p1.body.meta.total / 2));
    assert.equal(p1.body.data.length, 2);
    const ids1 = p1.body.data.map((a) => a._id);
    assert.ok(p2.body.data.every((a) => !ids1.includes(a._id)));
    await request(app).get('/api/announcements?limit=500').set(bearer(u.principal)).expect(400);
  });

  it('?mine=true returns only the caller\'s announcements', async () => {
    const res = await list(u.staffEce, '?mine=true&limit=50');
    assert.ok(res.body.data.length >= 3);
    assert.ok(res.body.data.every((a) => a.createdBy.email === 'ece@t.local'));
  });

  it('stats count per status within visibility', async () => {
    const res = await request(app).get('/api/announcements/stats').set(bearer(u.viewer)).expect(200);
    assert.equal(res.body.data.byStatus.draft, 0);
    assert.ok(res.body.data.byStatus.published >= 1);
  });
});

describe('expired announcements', () => {
  it('published/approved/pending items past their end time become EXPIRED; drafts do not', async () => {
    const past = new Date(Date.now() - 60_000);
    const base = { createdBy: u.staff._id, content: { text: 'x' }, targetScreens: [s.cse._id], startAt: new Date(Date.now() - 864e5), endAt: past };
    const [pub, appr, pend, draft] = await Announcement.create([
      { ...base, title: 'Expired published', status: 'published', ...approval(), publishedAt: new Date(Date.now() - 864e5) },
      { ...base, title: 'Expired approved', status: 'approved', ...approval() },
      { ...base, title: 'Expired pending', status: 'pending' },
      { ...base, title: 'Old draft stays', status: 'draft' },
    ]);

    const n = await expireDueAnnouncements();
    assert.ok(n >= 3);
    for (const doc of [pub, appr, pend]) {
      const fresh = await Announcement.findById(doc._id);
      assert.equal(fresh.status, 'expired', doc.title);
      assert.ok(fresh.expiredAt);
    }
    assert.equal((await Announcement.findById(draft._id)).status, 'draft');
    assert.ok(await AuditLog.exists({ action: 'announcement.expire', entityId: pub._id }));
  });

  it('expires on read (GET) without waiting for the background job', async () => {
    const a = await Announcement.create({
      title: 'About to expire', content: { text: 'x' }, createdBy: u.staff._id, status: 'published', ...approval(),
      publishedAt: new Date(Date.now() - 7200e3), endAt: new Date(Date.now() - 1000),
    });
    const res = await request(app).get(`/api/announcements/${a._id}`).set(bearer(u.staff)).expect(200);
    assert.equal(res.body.data.status, 'expired');
  });

  it('expired and not-yet-started content is excluded from the simulator feed', async () => {
    await Announcement.create([
      { title: 'Live now', content: { text: 'live' }, createdBy: u.staff._id, status: 'published', ...approval(), publishedAt: new Date(), targetScreens: [s.shared._id], startAt: new Date(Date.now() - 3600e3), endAt: new Date(Date.now() + 3600e3) },
      { title: 'Starts tomorrow', content: { text: 'later' }, createdBy: u.staff._id, status: 'published', ...approval(), publishedAt: new Date(), targetScreens: [s.shared._id], startAt: new Date(Date.now() + 864e5), endAt: new Date(Date.now() + 2 * 864e5) },
    ]);
    const res = await request(app).get(`/api/simulator/screens/${s.shared._id}/content`).expect(200);
    assert.deepEqual(res.body.data.playlist.map((p) => p.title), ['Live now']);
  });
});

describe('history', () => {
  it('returns the workflow and edit timeline for one announcement', async () => {
    const d = (await create(u.staff, valid())).body.data;
    await request(app).put(`/api/announcements/${d._id}`).set(bearer(u.staff)).send({ priority: 'normal' }).expect(200);
    await request(app).post(`/api/announcements/${d._id}/submit`).set(bearer(u.staff)).expect(200);
    const res = await request(app).get(`/api/announcements/${d._id}/history`).set(bearer(u.staff)).expect(200);
    const actions = res.body.data.map((e) => e.action);
    for (const a of ['announcement.create', 'announcement.update', 'announcement.submit', 'submitted']) assert.ok(actions.includes(a), a);
    await request(app).get(`/api/announcements/${d._id}/history`).set(bearer(u.staff2)).expect(404);
  });

  it('activity feed only shows announcements the user can see', async () => {
    const res = await request(app).get('/api/announcements/history?limit=50').set(bearer(u.staff2)).expect(200);
    assert.ok(res.body.data.every((e) => e.announcementTitle !== 'ECE Lab draft'));
    const all = await request(app).get('/api/announcements/history?limit=5').set(bearer(u.principal)).expect(200);
    assert.equal(all.body.meta.limit, 5);
  });
});

describe('assignable screens', () => {
  it('staff only gets screens for their department; principal gets all', async () => {
    const st = await request(app).get('/api/screens?assignable=true&limit=50').set(bearer(u.staff)).expect(200);
    assert.deepEqual(st.body.data.map((x) => x.code).sort(), ['AUDI', 'CSE-1']);
    const pr = await request(app).get('/api/screens?assignable=true&limit=50').set(bearer(u.principal)).expect(200);
    assert.equal(pr.body.data.length, 3);
  });
});
