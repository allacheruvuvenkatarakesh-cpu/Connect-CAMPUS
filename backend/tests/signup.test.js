// Student self sign-up over HTTP with MongoDB (college email only).
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import request from 'supertest';

process.env.SIGNUP_ENABLED = 'true';
process.env.SIGNUP_ALLOWED_DOMAINS = 'college.edu';

const { createApp } = await import('../src/app.js');
const { AuditLog, Campus, Department, User } = await import('../src/models/index.js');
const { TEST_PASSWORD, bearer, createUser, refreshCookieFrom, startDb, stopDb } = await import('./helpers/testUtils.js');

let app;
let cse;
before(async () => {
  await startDb();
  app = createApp();
  const campus = await Campus.create({ name: 'Main', code: 'MAIN' });
  cse = await Department.create({ name: 'Computer Science', code: 'CSE', campus: campus._id });
});
after(stopDb);

const signup = (body) => request(app).post('/api/auth/signup').send(body);

describe('student sign-up', () => {
  it('config lists the allowed domain and departments', async () => {
    const r = await request(app).get('/api/auth/signup-config').expect(200);
    assert.equal(r.body.data.enabled, true);
    assert.deepEqual(r.body.data.domains, ['college.edu']);
    assert.equal(r.body.data.departments[0].code, 'CSE');
  });

  it('creates a STUDENT, signs them in (token + refresh cookie) and audits it', async () => {
    const r = await signup({ name: 'Asha Reddy', email: 'Asha@College.edu', password: TEST_PASSWORD, department: String(cse._id) }).expect(201);
    assert.ok(r.body.data.accessToken);
    assert.ok(refreshCookieFrom(r));
    assert.equal(r.body.data.user.role, 'student');
    assert.equal(r.body.data.user.email, 'asha@college.edu');
    assert.equal(r.body.data.user.department.code, 'CSE');
    assert.deepEqual(r.body.data.user.permissions, ['announcements:read_published']);
    assert.ok(await AuditLog.findOne({ action: 'auth.register', outcome: 'success' }));
    await request(app).post('/api/auth/login').send({ email: 'asha@college.edu', password: TEST_PASSWORD }).expect(200);
  });

  it('refuses other domains, weak passwords, duplicates and role injection', async () => {
    const r1 = await signup({ name: 'Eve', email: 'eve@gmail.com', password: TEST_PASSWORD }).expect(400);
    assert.equal(r1.body.error.code, 'EMAIL_DOMAIN_NOT_ALLOWED');
    await signup({ name: 'Eve', email: 'eve@college.edu.evil.com', password: TEST_PASSWORD }).expect(400);
    assert.equal((await signup({ name: 'Weak', email: 'weak@college.edu', password: 'password' }).expect(400)).body.error.code, 'WEAK_PASSWORD');
    assert.equal((await signup({ name: 'Asha Again', email: 'asha@college.edu', password: TEST_PASSWORD }).expect(409)).body.error.code, 'EMAIL_TAKEN');
    await signup({ name: 'Mallory', email: 'mallory@college.edu', password: TEST_PASSWORD, role: 'super_admin' }).expect(400);
    assert.equal(await User.countDocuments({ email: 'mallory@college.edu' }), 0);
    await signup({ name: 'Ghost', email: 'ghost@college.edu', password: TEST_PASSWORD, department: '0123456789abcdef01234567' }).expect(400);
  });

  it('a signed-up student cannot do anything beyond reading', async () => {
    const student = await User.findOne({ email: 'asha@college.edu' });
    await request(app).post('/api/announcements').set(bearer(student)).send({ title: 'x' }).expect(403);
    await request(app).get('/api/users').set(bearer(student)).expect(403);
  });

  it('the admin-only /auth/register is unchanged', async () => {
    const student = await User.findOne({ email: 'asha@college.edu' });
    await request(app).post('/api/auth/register').set(bearer(student)).send({}).expect(403);
    const admin = await createUser({ role: 'super_admin', email: 'admin@college.edu' });
    assert.ok(admin);
  });
});
