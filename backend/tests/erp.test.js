import assert from 'node:assert/strict';
import http from 'node:http';
import { after, before, describe, it } from 'node:test';
import request from 'supertest';

// Phase 8 — ERP integration over HTTP with in-memory MongoDB and a LOCAL fake REST ERP.
// Requirement numbers refer to the Phase 8 test list.

// ---- fake REST ERP (data can be changed between syncs)
const ERP_KEY = 'erp-integration-key-41c8e2';
const day = (n) => new Date(Date.now() + n * 86400e3).toISOString().slice(0, 10);
let erpData;
let erpFail = null; // null | 500 | 401
const resetErp = () => {
  erpData = {
    '/v1/exams': { data: [
      { exam_id: 'EX-100', course: { name: 'Data Structures', code: 'CS201' }, dept: 'CSE', on: day(5), from: '10:00', to: '12:00', room: 'Block A 101' },
      { exam_id: 'EX-101', course: { name: 'Compilers' }, dept: 'CSE', on: '31-02-2027' }, // invalid date
      { exam_id: 'EX-100', course: { name: 'Data Structures', code: 'CS201' }, dept: 'CSE', on: day(5), from: '10:00', to: '12:00', room: 'Block A 101' }, // duplicate
      { course: { name: 'No id' }, dept: 'CSE', on: day(6) }, // no id → invalid
    ] },
    '/v1/holidays': [{ externalId: 'HOL-1', name: 'Sankranti', date: day(20) }],
  };
};
resetErp();
const fake = http.createServer((req, res) => {
  const send = (s, b) => {
    res.writeHead(s, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(b));
  };
  if (req.headers['x-api-key'] !== ERP_KEY || erpFail === 401) return send(401, { error: 'bad key' });
  if (erpFail === 500) return send(500, { error: 'down' });
  const p = req.url.split('?')[0];
  if (p === '/v1/health') return send(200, { ok: true });
  if (!erpData[p]) return send(404, {});
  return send(200, erpData[p]);
});
await new Promise((r) => fake.listen(0, '127.0.0.1', r));
const ERP_URL = `http://127.0.0.1:${fake.address().port}`;

process.env.ERP_ENCRYPTION_KEY = 'b'.repeat(64);
process.env.ERP_CRED_TEST_ERP = ERP_KEY;
process.env.ERP_RATE_LIMIT_PER_MINUTE = '60';
process.env.ERP_MAX_RETRIES = '0';

const { createApp } = await import('../src/app.js');
const { Announcement, AuditLog, Campus, Department, ErpConnection, ErpRecord, ErpSyncRun, Job, Notification, Screen } = await import('../src/models/index.js');
const { planAll, runDue } = await import('../src/jobs/scheduleWorker.js');
const { MockProvider } = await import('../src/services/ai/providers.js');
const { getAiProvider, setAiProvider } = await import('../src/services/ai/aiService.js');
const { bearer, createUser, startDb, stopDb } = await import('./helpers/testUtils.js');

const app = createApp();
const u = {};
let cseScreen;
const api = (user) => ({
  get: (p) => request(app).get(`/api/erp${p}`).set(bearer(user)),
  post: (p, b = {}) => request(app).post(`/api/erp${p}`).set(bearer(user)).send(b),
  put: (p, b = {}) => request(app).put(`/api/erp${p}`).set(bearer(user)).send(b),
  del: (p) => request(app).delete(`/api/erp${p}`).set(bearer(user)),
});
const restConn = (over = {}) => ({
  name: 'College ERP (test)',
  mode: 'rest',
  baseUrl: ERP_URL,
  testPath: '/v1/health',
  auth: { type: 'api_key_header', headerName: 'X-API-Key', credentialEnv: 'ERP_CRED_TEST_ERP' },
  endpoints: [
    { type: 'exam', path: '/v1/exams', fieldMap: { externalId: 'exam_id', subject: 'course.name', courseCode: 'course.code', department: 'dept', date: 'on', startTime: 'from', endTime: 'to', venue: 'room' } },
    { type: 'holiday', path: '/v1/holidays' },
  ],
  ...over,
});

before(async () => {
  await startDb();
  const campus = await Campus.create({ name: 'ERP College', code: 'ERPC' });
  const cse = await Department.create({ name: 'Computer Science and Engineering', code: 'CSE', campus: campus._id });
  cseScreen = await Screen.create({ name: 'CSE Block LED', code: 'ERP-CSE', slug: 'erp-cse', campus: campus._id, departments: [cse._id], dimensions: { widthPx: 384, heightPx: 96 } });
  u.admin = await createUser({ role: 'super_admin', email: 'admin@erp.local' });
  u.admin2 = await createUser({ role: 'super_admin', email: 'admin2@erp.local' });
  u.principal = await createUser({ role: 'principal', email: 'principal@erp.local' });
  u.staff = await createUser({ role: 'staff', email: 'staff@erp.local', department: cse._id, campus: campus._id });
  u.operator = await createUser({ role: 'led_operator', email: 'operator@erp.local' });
  u.viewer = await createUser({ role: 'viewer', email: 'viewer@erp.local' });
});

after(async () => {
  await stopDb();
  fake.close();
});

describe('10. unauthorized access', () => {
  it('no token 401; staff, operator, viewer 403; principal may read but not manage', async () => {
    await request(app).get('/api/erp/dashboard').expect(401);
    for (const who of ['staff', 'operator', 'viewer']) {
      await api(u[who]).get('/dashboard').expect(403);
      await api(u[who]).post('/connections', { name: 'x', mode: 'mock' }).expect(403);
    }
    await api(u.principal).get('/dashboard').expect(200);
    await api(u.principal).post('/connections', { name: 'Mine', mode: 'mock' }).expect(403);
    await api(u.principal).post('/sync', { connectionId: '0123456789abcdef01234567' }).expect(403);
  });
});

describe('connections and credentials', () => {
  let mockId;
  it('creates a MOCK connection with all endpoints; it is never "verified live"', async () => {
    const r = await api(u.admin).post('/connections', { name: 'Sample ERP', mode: 'mock' }).expect(201);
    mockId = r.body.data._id;
    assert.equal(r.body.data.endpoints.length, 7);
    assert.equal(r.body.data.state, 'mock');
    const t = await api(u.admin).post('/test-connection', { connectionId: mockId }).expect(200);
    assert.equal(t.body.data.ok, true);
    assert.equal(t.body.data.mock, true);
    assert.equal(t.body.data.verifiedLive, false);
  });

  it('stores an entered secret encrypted and never returns or logs it', async () => {
    const r = await api(u.admin).post('/connections', restConn({ name: 'Secret ERP', auth: { type: 'bearer', secret: 'super-secret-token-123' } })).expect(201);
    assert.equal(r.body.data.auth.hasStoredSecret, true);
    assert.equal(r.body.data.auth.credentialSource, 'stored');
    assert.ok(!JSON.stringify(r.body).includes('super-secret-token-123'));
    const raw = await ErpConnection.findById(r.body.data._id).select('+auth.encryptedSecret').lean();
    assert.ok(raw.auth.encryptedSecret.data && !JSON.stringify(raw).includes('super-secret-token-123'));
    const list = await api(u.principal).get('/connections').expect(200);
    assert.ok(!JSON.stringify(list.body).includes('encryptedSecret'));
    const audits = await AuditLog.find({ action: /^erp\./ }).lean();
    assert.ok(!JSON.stringify(audits).includes('super-secret-token-123'));
  });

  it('validates configuration: env var names, URLs, paths, field maps, intervals', async () => {
    const bad = [
      restConn({ name: 'Bad env', auth: { type: 'api_key_header', credentialEnv: 'JWT_SECRET' } }),
      restConn({ name: 'Bad url', baseUrl: 'http://169.254.169.254' }),
      restConn({ name: 'Bad path', endpoints: [{ type: 'exam', path: '//evil.example/x' }] }),
      restConn({ name: 'Bad map', endpoints: [{ type: 'exam', path: '/v1/exams', fieldMap: { salary: 'x' } }] }),
      restConn({ name: 'Too often', syncIntervalMinutes: 1 }),
      restConn({ name: 'No cred', auth: { type: 'bearer' } }),
      { name: 'Smuggle', mode: 'mock', liveVerifiedAt: new Date().toISOString() },
    ];
    for (const body of bad) {
      const r = await api(u.admin).post('/connections', body);
      assert.equal(r.status, 400, `${body.name}: ${JSON.stringify(r.body.error)}`);
    }
  });

  it('archive erases the stored secret', async () => {
    const r = await api(u.admin).post('/connections', restConn({ name: 'To archive', auth: { type: 'bearer', secret: 'tmp-secret-xyz' } })).expect(201);
    await api(u.admin).del(`/connections/${r.body.data._id}`).expect(200);
    const raw = await ErpConnection.findById(r.body.data._id).select('+auth.encryptedSecret').lean();
    assert.equal(raw.auth.encryptedSecret, null);
    assert.ok(raw.archivedAt);
    await api(u.admin).post('/sync', { connectionId: r.body.data._id }).expect(404);
  });
});

describe('1–4, 6–7. live REST connection, sync, duplicates, invalid data', () => {
  let connId;
  it('1. tests the REST ERP and marks it verified live', async () => {
    const r = await api(u.admin).post('/connections', restConn()).expect(201);
    connId = r.body.data._id;
    assert.equal(r.body.data.state, 'not_verified');
    const t = await api(u.admin).post('/test-connection', { connectionId: connId }).expect(200);
    assert.equal(t.body.data.ok, true);
    assert.equal(t.body.data.verifiedLive, true);
    assert.equal(t.body.data.connection.state, 'connected');
  });

  it('2. invalid credentials: test fails, verification is withdrawn, key not shown', async () => {
    process.env.ERP_CRED_TEST_ERP = 'wrong-key';
    const t = await api(u.admin).post('/test-connection', { connectionId: connId }).expect(200);
    process.env.ERP_CRED_TEST_ERP = ERP_KEY;
    assert.equal(t.body.data.ok, false);
    assert.equal(t.body.data.code, 'ERP_AUTH_FAILED');
    assert.equal(t.body.data.verifiedLive, false);
    assert.ok(!JSON.stringify(t.body).includes('wrong-key'));
    await api(u.admin).post('/test-connection', { connectionId: connId }).expect(200);
  });

  it('unsaved settings can be tested before saving (nothing is stored)', async () => {
    const before = await ErpConnection.countDocuments();
    const t = await api(u.admin).post('/test-connection', { config: { mode: 'rest', baseUrl: ERP_URL, testPath: '/v1/health', auth: { type: 'api_key_header', secret: ERP_KEY } } }).expect(200);
    assert.equal(t.body.data.ok, true);
    assert.equal(t.body.data.verifiedLive, false);
    assert.equal(await ErpConnection.countDocuments(), before);
  });

  it('4 & 7. manual sync imports valid data and keeps invalid items aside', async () => {
    const r = await api(u.admin).post('/sync', { connectionId: connId }).expect(200);
    const run = r.body.data;
    assert.equal(run.status, 'success');
    assert.equal(run.counts.fetched, 5);
    assert.equal(run.counts.created, 2);
    assert.equal(run.counts.invalid, 2);
    assert.equal(run.counts.duplicates, 1);
    const exam = await ErpRecord.findOne({ externalId: 'EX-100' }).lean();
    assert.equal(exam.data.subject, 'Data Structures');
    assert.equal(exam.data.venue, 'Block A 101');
    assert.ok(exam.department, 'department matched by code');
    const bad = await ErpRecord.findOne({ externalId: 'EX-101' }).lean();
    assert.equal(bad.status, 'invalid');
    assert.equal(bad.validationErrors[0].field, 'date');
    const list = await api(u.principal).get('/imported-records?status=invalid').expect(200);
    assert.equal(list.body.meta.total, 2);
  });

  it('6. duplicate prevention: syncing again changes nothing', async () => {
    const r = await api(u.admin).post('/sync', { connectionId: connId }).expect(200);
    assert.equal(r.body.data.counts.created, 0);
    assert.equal(r.body.data.counts.unchanged, 2);
    assert.equal(await ErpRecord.countDocuments({ connection: connId }), 4);
  });

  it('changed data becomes a new version; records the ERP dropped are marked removed', async () => {
    erpData['/v1/exams'].data[0].room = 'Block B 202';
    erpData['/v1/holidays'] = [];
    const r = await api(u.admin).post('/sync', { connectionId: connId }).expect(200);
    assert.equal(r.body.data.counts.updated, 1);
    const exam = await ErpRecord.findOne({ externalId: 'EX-100' }).lean();
    assert.equal(exam.version, 2);
    assert.equal(exam.data.venue, 'Block B 202');
    assert.equal((await ErpRecord.findOne({ externalId: 'HOL-1' }).lean()).status, 'removed');
    resetErp();
  });

  it('a second sync while one runs is refused (one at a time)', async () => {
    await ErpConnection.updateOne({ _id: connId }, { $set: { 'syncLock.owner': 'other', 'syncLock.until': new Date(Date.now() + 60_000) } });
    const r = await api(u.admin).post('/sync', { connectionId: connId }).expect(409);
    assert.equal(r.body.error.code, 'ERP_SYNC_IN_PROGRESS');
    await ErpConnection.updateOne({ _id: connId }, { $set: { 'syncLock.owner': null, 'syncLock.until': null } });
  });

  describe('3 & 11. failures, notification once, recovery', () => {
    it('a failed sync returns 502 with the run, notifies admins ONCE per failure streak', async () => {
      const notesBefore = await Notification.countDocuments({ type: 'erp_sync_failed' });
      const removedBefore = await ErpRecord.countDocuments({ connection: connId, status: 'removed' });
      erpFail = 500;
      const r1 = await api(u.admin).post('/sync', { connectionId: connId }).expect(502);
      assert.equal(r1.body.error.code, 'ERP_SYNC_FAILED');
      assert.equal(r1.body.error.details.run.status, 'failed');
      await api(u.admin).post('/sync', { connectionId: connId }).expect(502);
      const notes = (await Notification.countDocuments({ type: 'erp_sync_failed' })) - notesBefore;
      assert.equal(notes, 2, 'one per ERP manager (2 super admins), not one per failed attempt');
      assert.equal((await ErpConnection.findById(connId).lean()).consecutiveFailures, 2);
      assert.equal(await ErpRecord.countDocuments({ connection: connId, status: 'removed' }), removedBefore, 'a failed fetch never marks records removed');
    });

    it('11. recovers: the next successful sync resets the failure count', async () => {
      erpFail = null;
      const r = await api(u.admin).post('/sync', { connectionId: connId }).expect(200);
      assert.equal(r.body.data.status, 'success');
      const c = await ErpConnection.findById(connId).lean();
      assert.equal(c.consecutiveFailures, 0);
      assert.equal(c.lastSyncStatus, 'success');
    });

    it('a partial failure keeps the endpoints that worked', async () => {
      erpData['/v1/holidays'] = undefined;
      delete erpData['/v1/holidays'];
      const r = await api(u.admin).post('/sync', { connectionId: connId }).expect(200);
      assert.equal(r.body.data.status, 'partial');
      assert.equal(r.body.data.perType.find((p) => p.type === 'holiday').ok, false);
      assert.notEqual((await ErpRecord.findOne({ externalId: 'HOL-1' }).lean()).status, 'removed', 'not marked removed when its endpoint failed');
      resetErp();
    });
  });

  describe('5. scheduled synchronisation (Phase 6 job queue)', () => {
    it('enqueues one job per interval slot and runs it', async () => {
      await api(u.admin).put(`/connections/${connId}`, { syncIntervalMinutes: 60 }).expect(200);
      const later = new Date(Date.now() + 2 * 3600e3);
      await planAll(later);
      await planAll(later); // planning twice must not duplicate
      assert.equal(await Job.countDocuments({ type: 'erp.sync', ref: connId }), 1);
      const runsBefore = await ErpSyncRun.countDocuments({ connection: connId, trigger: 'scheduled' });
      await runDue(later);
      assert.equal(await ErpSyncRun.countDocuments({ connection: connId, trigger: 'scheduled' }), runsBefore + 1);
    });

    it('11. a failed scheduled sync is retried by the queue and recovers', async () => {
      const t = new Date(Date.now() + 5 * 3600e3);
      erpFail = 500;
      await planAll(t);
      await runDue(t, { max: 1 }); // one attempt (the retry is due a few seconds later in real time)
      const job = await Job.findOne({ type: 'erp.sync', ref: connId }).sort({ createdAt: -1 }).lean();
      assert.equal(job.status, 'queued', 'scheduled for a retry');
      assert.ok(job.attempts >= 1 && job.lastError);
      erpFail = null;
      await runDue(new Date(job.runAt.getTime() + 1000), { max: 1 });
      const after = await Job.findById(job._id).lean();
      assert.equal(after.status, 'completed');
      const last = await ErpSyncRun.findOne({ connection: connId }).sort({ startedAt: -1 }).lean();
      assert.equal(last.trigger, 'retry');
      assert.equal(last.status, 'success');
    });

    it('a run interrupted by a crash is closed as failed by the planner', async () => {
      const stuck = await ErpSyncRun.create({ connection: connId, mode: 'rest', trigger: 'scheduled', status: 'running', startedAt: new Date(Date.now() - 3600e3) });
      await planAll(new Date());
      const r = await ErpSyncRun.findById(stuck._id).lean();
      assert.equal(r.status, 'failed');
      assert.match(r.message, /Interrupted/);
      await api(u.admin).put(`/connections/${connId}`, { syncIntervalMinutes: 0 }).expect(200);
    });
  });

  describe('8–9. announcement drafts and the human approval workflow', () => {
    let recordId;
    let annId;
    it('8. preview shows the draft and what is missing; nothing is created', async () => {
      recordId = String((await ErpRecord.findOne({ externalId: 'EX-100' }).lean())._id);
      const before = await Announcement.countDocuments();
      const r = await api(u.principal).get(`/records/${recordId}`).expect(200);
      assert.equal(r.body.data.eligible, true);
      assert.equal(r.body.data.preview.title, 'Examination: Data Structures (CS201)');
      assert.equal(r.body.data.preview.screens[0].name, 'CSE Block LED');
      assert.equal(await Announcement.countDocuments(), before);
    });

    it('only ERP managers may create drafts', async () => {
      await api(u.principal).post(`/records/${recordId}/create-announcement`).expect(403);
      await api(u.staff).post(`/records/${recordId}/create-announcement`).expect(403);
    });

    it('8. creates a DRAFT through the normal announcement rules', async () => {
      const r = await api(u.admin).post(`/records/${recordId}/create-announcement`, {}).expect(201);
      const a = r.body.data.announcement;
      annId = a._id;
      assert.equal(a.status, 'draft');
      assert.equal(a.category, 'examination');
      assert.equal(a.audience, 'students');
      assert.equal(a.targetScreens[0].name, 'CSE Block LED');
      assert.equal(a.targetDepartments[0].code, 'CSE');
      assert.equal(a.erpSource.type, 'exam');
      assert.equal(a.erpSource.mock, false);
      const rec = await ErpRecord.findById(recordId).lean();
      assert.equal(rec.status, 'draft_created');
      assert.ok(await AuditLog.exists({ action: 'erp.record.draft', entityId: recordId }));
    });

    it('6. no duplicate draft for the same record version', async () => {
      const r = await api(u.admin).post(`/records/${recordId}/create-announcement`, {}).expect(409);
      assert.equal(r.body.error.code, 'ERP_DRAFT_EXISTS');
      assert.equal(await Announcement.countDocuments({ 'erpSource.record': recordId }), 1);
    });

    it('erpSource cannot be forged through the normal announcement API', async () => {
      const r = await request(app).post('/api/announcements').set(bearer(u.admin)).send({ title: 'Forged', category: 'general', content: { text: 'x' }, erpSource: { record: recordId } });
      assert.equal(r.status, 400);
    });

    it('9. never published automatically: it waits for a person to submit and the Principal to approve', async () => {
      assert.equal((await Announcement.findById(annId).lean()).status, 'draft');
      const s = await request(app).post(`/api/announcements/${annId}/submit`).set(bearer(u.admin)).expect(200);
      assert.equal(s.body.data.status, 'pending');
      const a = await request(app).post(`/api/approvals/${annId}/approve`).set(bearer(u.principal)).send({ comment: 'ok' }).expect(200);
      assert.ok(['approved', 'scheduled'].includes(a.body.data.announcement.status), a.body.data.announcement.status);
      assert.notEqual((await Announcement.findById(annId).lean()).status, 'published', 'approval does not publish; an operator publishes');
      const detail = await api(u.principal).get(`/records/${recordId}`).expect(200);
      assert.ok(['approved', 'scheduled'].includes(detail.body.data.announcement.status));
    });

    it('a changed record is flagged and may get a new draft for the new version', async () => {
      erpData['/v1/exams'].data[0].from = '11:00';
      await api(u.admin).post('/sync', { connectionId: connId }).expect(200);
      const rec = await ErpRecord.findById(recordId).lean();
      assert.equal(rec.changedSinceDraft, true);
      assert.equal(rec.status, 'updated');
      const r = await api(u.admin).post(`/records/${recordId}/create-announcement`, {}).expect(201);
      assert.match(r.body.data.announcement.description, /11:00 AM/);
      resetErp();
    });

    it('invalid and past records cannot become announcements', async () => {
      const bad = await ErpRecord.findOne({ externalId: 'EX-101' }).lean();
      const r = await api(u.admin).post(`/records/${bad._id}/create-announcement`, {}).expect(422);
      assert.equal(r.body.error.code, 'ERP_RECORD_NOT_ELIGIBLE');
      const past = await ErpRecord.create({ connection: connId, type: 'holiday', externalId: 'HOL-OLD', hash: 'x', data: { externalId: 'HOL-OLD', name: 'Old', date: '2020-01-01' } });
      const p = await api(u.admin).post(`/records/${past._id}/create-announcement`, {}).expect(422);
      assert.equal(p.body.error.code, 'ERP_RECORD_EXPIRED');
    });

    it('Telugu via the Phase 7 AI module: the draft then needs the human review before submission', async () => {
      const real = getAiProvider();
      setAiProvider(new MockProvider());
      try {
        const hol = await ErpRecord.findOne({ externalId: 'HOL-1' }).lean();
        const r = await api(u.admin).post(`/records/${hol._id}/create-announcement`, { translate: true, targetScreens: [String(cseScreen._id)] }).expect(201);
        const a = r.body.data.announcement;
        assert.equal(a.generatedByAI, true);
        assert.equal(a.primaryLanguage, 'both');
        assert.ok(a.languageVersions.te?.title);
        const s = await request(app).post(`/api/announcements/${a._id}/submit`).set(bearer(u.admin)).expect(400);
        assert.ok(s.body.error.details.some((d) => d.field === 'aiReview'));
      } finally {
        setAiProvider(real);
      }
    });
  });

  describe('automatic drafts', () => {
    it('eligible new records become drafts only (never submitted); one summary notification', async () => {
      const r = await api(u.admin).post('/connections', { name: 'Auto drafts (mock)', mode: 'mock', autoDraftTypes: ['holiday', 'event'] }).expect(201);
      const notesBefore = await Notification.countDocuments({ type: 'erp_drafts_created' });
      const s = await api(u.admin).post('/sync', { connectionId: r.body.data._id }).expect(200);
      assert.ok(s.body.data.counts.drafts >= 3, JSON.stringify(s.body.data.counts));
      const drafts = await Announcement.find({ 'erpSource.connection': r.body.data._id }).lean();
      assert.ok(drafts.every((d) => d.status === 'draft' && d.erpSource.mock && d.title.startsWith('[MOCK]')));
      assert.equal((await Notification.countDocuments({ type: 'erp_drafts_created' })) - notesBefore, 1);
      const again = await api(u.admin).post('/sync', { connectionId: r.body.data._id }).expect(200);
      assert.equal(again.body.data.counts.drafts, 0, 'unchanged records do not create drafts again');
    });
  });

  describe('dashboard and history', () => {
    it('shows status, totals, success/failure counts, pending drafts and recent logs', async () => {
      const r = await api(u.principal).get('/dashboard').expect(200);
      const d = r.body.data;
      assert.ok(d.totals.importedRecords > 0);
      assert.ok(d.totals.successfulSyncs > 0);
      assert.ok(d.totals.failedSyncs > 0);
      assert.ok(d.totals.pendingDrafts > 0);
      assert.ok(d.recentRuns.length > 0);
      assert.ok(d.totals.lastSyncAt);
      assert.ok(d.connections.some((c) => c.state === 'connected'));
      assert.ok(d.connections.some((c) => c.state === 'mock'));
      assert.deepEqual(d.environment.credentialEnvs, ['ERP_CRED_TEST_ERP'], 'names only');
      assert.ok(!JSON.stringify(d).includes(ERP_KEY));
      const h = await api(u.principal).get(`/sync-history?connection=${connId}&status=failed`).expect(200);
      assert.ok(h.body.data.every((x) => x.status === 'failed'));
    });
  });

  describe('rate limiting', () => {
    it('sync and test calls are limited per user', async () => {
      let limited = null;
      for (let i = 0; i < 70 && !limited; i += 1) {
        const r = await api(u.admin2).post('/test-connection', { connectionId: connId });
        if (r.status === 429) limited = r;
      }
      assert.ok(limited);
      assert.equal(limited.body.error.code, 'RATE_LIMITED');
      await api(u.admin).post('/test-connection', { connectionId: connId }).expect(200);
    });
  });
});
