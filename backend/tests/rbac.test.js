import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import express from 'express';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { PERMISSIONS } from '../src/config/permissions.js';
import { authenticate } from '../src/middleware/authMiddleware.js';
import { errorHandler } from '../src/middleware/errorHandler.js';
import { requirePermission } from '../src/middleware/roleMiddleware.js';
import { AuditLog, User } from '../src/models/index.js';
import { TEST_PASSWORD, bearer, createUser, startDb, stopDb } from './helpers/testUtils.js';

let app;
const u = {};

before(async () => {
  await startDb();
  app = createApp();
  u.admin = await createUser({ role: 'super_admin', email: 'admin@test.local' });
  u.adminApprover = await createUser({ role: 'super_admin', email: 'admin.approver@test.local', canApproveAnnouncements: true });
  u.principal = await createUser({ role: 'principal', email: 'principal@test.local' });
  u.staff = await createUser({ role: 'staff', email: 'staff@test.local' });
  u.operator = await createUser({ role: 'led_operator', email: 'operator@test.local' });
  u.viewer = await createUser({ role: 'viewer', email: 'viewer@test.local' });
});
after(stopDb);

const newUser = (over = {}) => ({
  name: 'Created User',
  email: `created.${Math.random().toString(36).slice(2, 8)}@test.local`,
  role: 'staff',
  password: 'Temp-Password-2026',
  ...over,
});

describe('staff trying admin endpoints', () => {
  it('cannot list users', async () => {
    const res = await request(app).get('/api/users').set(bearer(u.staff)).expect(403);
    assert.equal(res.body.error.code, 'FORBIDDEN');
  });

  it('cannot create users via /users or /auth/register', async () => {
    await request(app).post('/api/users').set(bearer(u.staff)).send(newUser()).expect(403);
    await request(app).post('/api/auth/register').set(bearer(u.staff)).send(newUser()).expect(403);
  });

  it('cannot change roles (including its own)', async () => {
    await request(app).put(`/api/users/${u.staff._id}`).set(bearer(u.staff)).send({ role: 'super_admin' }).expect(403);
    assert.equal((await User.findById(u.staff._id)).role, 'staff');
  });

  it('denied attempts are written to the audit log', async () => {
    await new Promise((r) => setTimeout(r, 150)); // let earlier fire-and-forget audit writes land
    const before = await AuditLog.countDocuments({ action: 'access.denied', actor: u.staff._id });
    await request(app).delete(`/api/users/${u.viewer._id}`).set(bearer(u.staff)).expect(403);
    // audit write is fire-and-forget; give it a moment
    await new Promise((r) => setTimeout(r, 100));
    assert.equal(await AuditLog.countDocuments({ action: 'access.denied', actor: u.staff._id }), before + 1);
  });
});

describe('role access to Phase 1 resources', () => {
  for (const role of ['admin', 'principal', 'staff', 'operator']) {
    it(`${role} can read screens and the dashboard`, async () => {
      await request(app).get('/api/screens').set(bearer(u[role])).expect(200);
      await request(app).get('/api/dashboard/summary').set(bearer(u[role])).expect(200);
    });
  }

  it('viewer cannot read screens or the dashboard', async () => {
    await request(app).get('/api/screens').set(bearer(u.viewer)).expect(403);
    await request(app).get('/api/dashboard/summary').set(bearer(u.viewer)).expect(403);
  });

  it('principal cannot list or create users (user management is Super Admin only)', async () => {
    await request(app).get('/api/users').set(bearer(u.principal)).expect(403);
    await request(app).post('/api/users').set(bearer(u.principal)).send(newUser()).expect(403);
  });

  it('the simulator feed stays public (simulated screens only)', async () => {
    await request(app).get('/api/simulator/screens/000000000000000000000000/content').expect(404);
  });
});

describe('Super Admin user management', () => {
  it('creates a user (201) without leaking the password hash', async () => {
    const res = await request(app).post('/api/users').set(bearer(u.admin)).send(newUser({ email: 'new.staff@test.local' })).expect(201);
    assert.equal(res.body.data.email, 'new.staff@test.local');
    assert.equal(res.body.data.mustChangePassword, true);
    assert.ok(!JSON.stringify(res.body).includes('passwordHash'));
    const saved = await User.findOne({ email: 'new.staff@test.local' }).select('+passwordHash');
    assert.notEqual(saved.passwordHash, 'Temp-Password-2026');
    assert.match(saved.passwordHash, /^\$2[aby]\$12\$/);
  });

  it('/auth/register works for the Super Admin', async () => {
    await request(app).post('/api/auth/register').set(bearer(u.admin)).send(newUser()).expect(201);
  });

  it('rejects duplicate emails, weak passwords, invalid roles and unknown fields', async () => {
    const dup = await request(app).post('/api/users').set(bearer(u.admin)).send(newUser({ email: 'staff@test.local' })).expect(409);
    assert.equal(dup.body.error.code, 'CONFLICT');
    const weak = await request(app).post('/api/users').set(bearer(u.admin)).send(newUser({ password: 'password' })).expect(400);
    assert.equal(weak.body.error.code, 'WEAK_PASSWORD');
    await request(app).post('/api/users').set(bearer(u.admin)).send(newUser({ role: 'god_mode' })).expect(400);
    await request(app).post('/api/users').set(bearer(u.admin)).send(newUser({ tokenVersion: 5 })).expect(400);
  });

  it('lists users with pagination and filters', async () => {
    const res = await request(app).get('/api/users?role=principal&limit=5').set(bearer(u.admin)).expect(200);
    assert.ok(res.body.data.every((x) => x.role === 'principal'));
    assert.equal(res.body.meta.limit, 5);
    const search = await request(app).get('/api/users?search=operator@').set(bearer(u.admin)).expect(200);
    assert.equal(search.body.data[0].email, 'operator@test.local');
  });

  it('cannot change its own role or disable itself', async () => {
    const r1 = await request(app).put(`/api/users/${u.admin._id}`).set(bearer(u.admin)).send({ role: 'viewer' }).expect(403);
    assert.equal(r1.body.error.code, 'CANNOT_CHANGE_OWN_ROLE');
    const r2 = await request(app).put(`/api/users/${u.admin._id}`).set(bearer(u.admin)).send({ isActive: false }).expect(403);
    assert.equal(r2.body.error.code, 'CANNOT_DISABLE_SELF');
  });

  it("changing a user's role ends that user's existing sessions immediately", async () => {
    const target = await createUser({ role: 'staff', email: 'promote@test.local' });
    const oldHeaders = bearer(target);
    await request(app).put(`/api/users/${target._id}`).set(bearer(u.admin)).send({ role: 'led_operator' }).expect(200);
    const res = await request(app).get('/api/auth/profile').set(oldHeaders).expect(401);
    assert.equal(res.body.error.code, 'SESSION_REVOKED');
    const login = await request(app).post('/api/auth/login').send({ email: 'promote@test.local', password: TEST_PASSWORD }).expect(200);
    assert.equal(login.body.data.user.role, 'led_operator');
  });

  it('disabling a user blocks their login', async () => {
    const target = await createUser({ email: 'to-disable@test.local' });
    await request(app).put(`/api/users/${target._id}`).set(bearer(u.admin)).send({ isActive: false }).expect(200);
    const res = await request(app).post('/api/auth/login').send({ email: 'to-disable@test.local', password: TEST_PASSWORD }).expect(403);
    assert.equal(res.body.error.code, 'ACCOUNT_DISABLED');
  });

  it('resets a password to a temporary one that must be changed', async () => {
    const target = await createUser({ email: 'reset@test.local' });
    await request(app).post(`/api/users/${target._id}/reset-password`).set(bearer(u.admin)).send({ newPassword: 'Temporary-Pass-99' }).expect(200);
    const login = await request(app).post('/api/auth/login').send({ email: 'reset@test.local', password: 'Temporary-Pass-99' }).expect(200);
    assert.equal(login.body.data.user.mustChangePassword, true);
  });

  it('soft-deletes a user; deleted users cannot log in and cannot delete themselves', async () => {
    const target = await createUser({ email: 'delete-me@test.local' });
    await request(app).delete(`/api/users/${target._id}`).set(bearer(u.admin)).expect(200);
    await request(app).post('/api/auth/login').send({ email: 'delete-me@test.local', password: TEST_PASSWORD }).expect(401);
    const still = await User.findById(target._id).setOptions({ withDeleted: true });
    assert.equal(still.isDeleted, true);
    await request(app).delete(`/api/users/${u.admin._id}`).set(bearer(u.admin)).expect(403);
  });

  it('returns 400 for malformed ids and 404 for unknown users', async () => {
    await request(app).get('/api/users/abc').set(bearer(u.admin)).expect(400);
    await request(app).get('/api/users/000000000000000000000000').set(bearer(u.admin)).expect(404);
  });
});

/**
 * The approval and publishing ENDPOINTS arrive in Phases 3–5. These tests lock in the
 * permission rules they will use, through the real authenticate + requirePermission middleware.
 */
describe('workflow permissions (approve / publish / emergency)', () => {
  const probe = express();
  probe.get('/approve', authenticate, requirePermission(PERMISSIONS.ANN_APPROVE), (_req, res) => res.json({ ok: true }));
  probe.get('/publish', authenticate, requirePermission(PERMISSIONS.ANN_PUBLISH), (_req, res) => res.json({ ok: true }));
  probe.get('/emergency', authenticate, requirePermission(PERMISSIONS.EMERGENCY_AUTHORIZE), (_req, res) => res.json({ ok: true }));
  probe.get('/create', authenticate, requirePermission(PERMISSIONS.ANN_CREATE), (_req, res) => res.json({ ok: true }));
  probe.use(errorHandler);

  // Phase 4: approval powers need explicit authorisation for Super Admins (adminApprover).
  const expectations = {
    approve: { admin: 403, adminApprover: 200, principal: 200, staff: 403, operator: 403, viewer: 403 },
    publish: { admin: 200, adminApprover: 200, principal: 403, staff: 403, operator: 200, viewer: 403 },
    emergency: { admin: 403, adminApprover: 200, principal: 200, staff: 403, operator: 403, viewer: 403 },
    create: { admin: 200, adminApprover: 200, principal: 403, staff: 200, operator: 403, viewer: 403 },
  };

  for (const [action, byRole] of Object.entries(expectations)) {
    for (const [role, status] of Object.entries(byRole)) {
      it(`${role} → ${action}: ${status}`, async () => {
        await request(probe).get(`/${action}`).set(bearer(u[role])).expect(status);
      });
    }
  }
});
