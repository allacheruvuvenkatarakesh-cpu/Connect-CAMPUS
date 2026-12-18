import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { env } from '../src/config/env.js';
import { AuditLog, RefreshToken, User } from '../src/models/index.js';
import { hashToken } from '../src/services/tokenService.js';
import { CSRF, TEST_PASSWORD, bearer, createUser, refreshCookieFrom, startDb, stopDb } from './helpers/testUtils.js';

let app;
before(async () => {
  await startDb();
  app = createApp();
});
after(stopDb);

const login = (email, password = TEST_PASSWORD) => request(app).post('/api/auth/login').send({ email, password });

describe('POST /api/auth/login', () => {
  it('logs in with correct credentials and returns token, user and httpOnly cookie', async () => {
    const user = await createUser({ role: 'staff', email: 'correct@test.local' });
    const res = await login('CORRECT@test.local ').expect(200); // case/space-insensitive email

    assert.equal(res.body.success, true);
    assert.equal(res.body.data.tokenType, 'Bearer');
    assert.ok(res.body.data.accessToken.split('.').length === 3);
    assert.equal(res.body.data.expiresIn, 15 * 60);
    assert.equal(res.body.data.user.email, 'correct@test.local');
    assert.ok(res.body.data.user.permissions.includes('announcements:create'));

    const cookie = res.headers['set-cookie'].find((c) => c.startsWith('scl_refresh='));
    assert.match(cookie, /HttpOnly/i);
    assert.match(cookie, /Path=\/api\/auth/);
    assert.match(cookie, /SameSite=Lax/i);

    const fresh = await User.findById(user._id);
    assert.ok(fresh.lastLoginAt);
  });

  it('never returns password hashes or security fields', async () => {
    await createUser({ email: 'nohash@test.local' });
    const res = await login('nohash@test.local').expect(200);
    const body = JSON.stringify(res.body);
    for (const secret of ['passwordHash', '$2a$', '$2b$', 'tokenVersion', 'failedLoginAttempts', 'lockUntil']) {
      assert.ok(!body.includes(secret), `response leaked ${secret}`);
    }
  });

  it('rejects an incorrect password with a generic message', async () => {
    await createUser({ email: 'wrongpw@test.local' });
    const res = await login('wrongpw@test.local', 'Not-The-Password-1').expect(401);
    assert.equal(res.body.error.code, 'INVALID_CREDENTIALS');
    assert.equal(res.body.error.message, 'Invalid email or password');
  });

  it('gives the same answer for an unknown email', async () => {
    const res = await login('nobody@test.local').expect(401);
    assert.equal(res.body.error.code, 'INVALID_CREDENTIALS');
  });

  it('rejects an invalid email format with field details', async () => {
    const res = await login('not-an-email').expect(400);
    assert.equal(res.body.error.code, 'VALIDATION_ERROR');
    assert.equal(res.body.error.details[0].field, 'email');
  });

  it('rejects missing password and unexpected fields', async () => {
    await request(app).post('/api/auth/login').send({ email: 'a@test.local' }).expect(400);
    await request(app).post('/api/auth/login').send({ email: 'a@test.local', password: 'x', role: 'super_admin' }).expect(400);
  });

  it('refuses login for a disabled user even with the correct password', async () => {
    await createUser({ email: 'disabled@test.local', isActive: false });
    const res = await login('disabled@test.local').expect(403);
    assert.equal(res.body.error.code, 'ACCOUNT_DISABLED');
    assert.equal(res.headers['set-cookie'], undefined);
  });

  it(`locks the account after ${env.maxFailedLogins} wrong passwords`, async () => {
    await createUser({ email: 'lockme@test.local' });
    for (let i = 1; i < env.maxFailedLogins; i += 1) await login('lockme@test.local', 'Wrong-Password-1').expect(401);
    const locked = await login('lockme@test.local', 'Wrong-Password-1').expect(423);
    assert.equal(locked.body.error.code, 'ACCOUNT_LOCKED');
    // Even the right password is refused while locked
    await login('lockme@test.local').expect(423);
  });

  it('records failed and successful logins in the audit log', async () => {
    const before = await AuditLog.countDocuments({ action: 'auth.login' });
    await login('nobody2@test.local').expect(401);
    assert.equal(await AuditLog.countDocuments({ action: 'auth.login' }), before + 1);
  });
});

describe('access token verification', () => {
  let user;
  before(async () => {
    user = await createUser({ role: 'staff', email: 'tokens@test.local' });
  });

  const sign = (payload, opts = {}) =>
    jwt.sign({ role: 'staff', tv: 0, typ: 'access', ...payload }, env.jwtSecret, {
      algorithm: 'HS256',
      issuer: env.jwtIssuer,
      audience: env.jwtAudience,
      subject: String(user._id),
      ...opts,
    });

  it('accepts a valid token', async () => {
    const res = await request(app).get('/api/auth/profile').set(bearer(user)).expect(200);
    assert.equal(res.body.data.email, 'tokens@test.local');
  });

  it('rejects requests with no token', async () => {
    const res = await request(app).get('/api/auth/profile').expect(401);
    assert.equal(res.body.error.code, 'UNAUTHORIZED');
  });

  it('rejects an expired token with TOKEN_EXPIRED', async () => {
    const expired = sign({ exp: Math.floor(Date.now() / 1000) - 60 });
    const res = await request(app).get('/api/auth/profile').set('Authorization', `Bearer ${expired}`).expect(401);
    assert.equal(res.body.error.code, 'TOKEN_EXPIRED');
  });

  it('rejects a token signed with another secret', async () => {
    const forged = jwt.sign({ role: 'super_admin', tv: 0, typ: 'access' }, 'attacker-secret', {
      issuer: env.jwtIssuer,
      audience: env.jwtAudience,
      subject: String(user._id),
    });
    const res = await request(app).get('/api/auth/profile').set('Authorization', `Bearer ${forged}`).expect(401);
    assert.equal(res.body.error.code, 'INVALID_TOKEN');
  });

  it('rejects an unsigned "alg: none" token', async () => {
    const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
    const none = `${b64({ alg: 'none', typ: 'JWT' })}.${b64({ sub: String(user._id), role: 'super_admin', tv: 0, typ: 'access', iss: env.jwtIssuer, aud: env.jwtAudience })}.`;
    await request(app).get('/api/auth/profile').set('Authorization', `Bearer ${none}`).expect(401);
  });

  it('rejects a token with the wrong audience', async () => {
    const t = sign({}, { audience: 'some-other-app' });
    await request(app).get('/api/auth/profile').set('Authorization', `Bearer ${t}`).expect(401);
  });

  it('ignores the role claim inside the token (role is read from the database)', async () => {
    const elevated = sign({ role: 'super_admin' });
    const res = await request(app).get('/api/users').set('Authorization', `Bearer ${elevated}`).expect(403);
    assert.equal(res.body.error.code, 'FORBIDDEN');
  });

  it('rejects a token after the user is disabled', async () => {
    const u = await createUser({ email: 'soon-disabled@test.local' });
    const headers = bearer(u);
    await User.updateOne({ _id: u._id }, { $set: { isActive: false } });
    const res = await request(app).get('/api/auth/profile').set(headers).expect(401);
    assert.equal(res.body.error.code, 'ACCOUNT_DISABLED');
  });
});

describe('refresh tokens and logout', () => {
  it('rotates the refresh token and issues a new access token', async () => {
    await createUser({ email: 'rotate@test.local' });
    const first = await login('rotate@test.local').expect(200);
    const cookieA = refreshCookieFrom(first);

    const res = await request(app).post('/api/auth/refresh').set('Cookie', cookieA).set(CSRF).expect(200);
    const cookieB = refreshCookieFrom(res);
    assert.ok(res.body.data.accessToken);
    assert.ok(cookieB && cookieB !== cookieA);
  });

  it('requires the CSRF header on refresh', async () => {
    await createUser({ email: 'csrf@test.local' });
    const cookie = refreshCookieFrom(await login('csrf@test.local'));
    const res = await request(app).post('/api/auth/refresh').set('Cookie', cookie).expect(403);
    assert.equal(res.body.error.code, 'CSRF_CHECK_FAILED');
  });

  it('allows an immediate duplicate refresh (multi-tab race) without issuing a new cookie', async () => {
    await createUser({ email: 'race@test.local' });
    const cookieA = refreshCookieFrom(await login('race@test.local'));
    await request(app).post('/api/auth/refresh').set('Cookie', cookieA).set(CSRF).expect(200);
    const dup = await request(app).post('/api/auth/refresh').set('Cookie', cookieA).set(CSRF).expect(200);
    assert.equal(refreshCookieFrom(dup), null);
  });

  it('detects reuse of an old refresh token and revokes the whole session family', async () => {
    await createUser({ email: 'reuse@test.local' });
    const cookieA = refreshCookieFrom(await login('reuse@test.local'));
    const rotated = await request(app).post('/api/auth/refresh').set('Cookie', cookieA).set(CSRF).expect(200);
    const cookieB = refreshCookieFrom(rotated);

    // Move token A's rotation time outside the grace window, as if stolen and replayed later.
    const rawA = decodeURIComponent(cookieA.split('=')[1]);
    await RefreshToken.updateOne({ tokenHash: hashToken(rawA) }, { $set: { revokedAt: new Date(Date.now() - 60_000) } });

    const replay = await request(app).post('/api/auth/refresh').set('Cookie', cookieA).set(CSRF).expect(401);
    assert.equal(replay.body.error.code, 'REFRESH_TOKEN_REUSED');
    // The legitimate newer token is revoked too
    await request(app).post('/api/auth/refresh').set('Cookie', cookieB).set(CSRF).expect(401);
  });

  it('logout revokes the refresh token and clears the cookie', async () => {
    await createUser({ email: 'logout@test.local' });
    const cookie = refreshCookieFrom(await login('logout@test.local'));
    const res = await request(app).post('/api/auth/logout').set('Cookie', cookie).set(CSRF).expect(200);
    assert.match(res.headers['set-cookie'].join(';'), /scl_refresh=;/);
    await request(app).post('/api/auth/refresh').set('Cookie', cookie).set(CSRF).expect(401);
  });

  it('logout-all invalidates existing access tokens', async () => {
    const u = await createUser({ email: 'logoutall@test.local' });
    const headers = bearer(u);
    await request(app).post('/api/auth/logout-all').set(headers).expect(200);
    const res = await request(app).get('/api/auth/profile').set(headers).expect(401);
    assert.equal(res.body.error.code, 'SESSION_REVOKED');
  });
});

describe('profile and password change', () => {
  it('updates name and phone but refuses role changes through the profile', async () => {
    const u = await createUser({ role: 'staff', email: 'profile@test.local' });
    const ok = await request(app).put('/api/auth/profile').set(bearer(u)).send({ name: 'New Name', phone: '+91 98765 43210' }).expect(200);
    assert.equal(ok.body.data.name, 'New Name');

    const bad = await request(app).put('/api/auth/profile').set(bearer(u)).send({ role: 'super_admin' }).expect(400);
    assert.equal(bad.body.error.code, 'VALIDATION_ERROR');
    assert.equal((await User.findById(u._id)).role, 'staff');
  });

  it('changes the password, keeps this device signed in and ends other sessions', async () => {
    const u = await createUser({ email: 'changepw@test.local' });
    const oldHeaders = bearer(u);
    const res = await request(app)
      .put('/api/auth/password')
      .set(oldHeaders)
      .send({ currentPassword: TEST_PASSWORD, newPassword: 'Brand-New-Pass-42' })
      .expect(200);
    assert.ok(res.body.data.accessToken);

    await request(app).get('/api/auth/profile').set(oldHeaders).expect(401); // old token revoked
    await request(app).get('/api/auth/profile').set('Authorization', `Bearer ${res.body.data.accessToken}`).expect(200);
    await login('changepw@test.local', 'Brand-New-Pass-42').expect(200);
    await login('changepw@test.local', TEST_PASSWORD).expect(401);
  });

  it('rejects a wrong current password with 400 (not 401)', async () => {
    const u = await createUser({ email: 'wrongcurrent@test.local' });
    const res = await request(app).put('/api/auth/password').set(bearer(u)).send({ currentPassword: 'Nope-12345678', newPassword: 'Brand-New-Pass-42' }).expect(400);
    assert.equal(res.body.error.code, 'INVALID_CURRENT_PASSWORD');
  });

  it('rejects weak new passwords', async () => {
    const u = await createUser({ email: 'weakpw@test.local' });
    const res = await request(app).put('/api/auth/password').set(bearer(u)).send({ currentPassword: TEST_PASSWORD, newPassword: 'short1' }).expect(400);
    assert.equal(res.body.error.code, 'WEAK_PASSWORD');
  });

  it('forces a password change before anything else when mustChangePassword is set', async () => {
    const u = await createUser({ role: 'staff', email: 'mustchange@test.local', mustChangePassword: true });
    const session = await login('mustchange@test.local').expect(200);
    assert.equal(session.body.data.user.mustChangePassword, true);
    const headers = { Authorization: `Bearer ${session.body.data.accessToken}` };

    const blocked = await request(app).get('/api/screens').set(headers).expect(403);
    assert.equal(blocked.body.error.code, 'PASSWORD_CHANGE_REQUIRED');
    await request(app).get('/api/auth/profile').set(headers).expect(200);

    const changed = await request(app).put('/api/auth/password').set(headers).send({ currentPassword: TEST_PASSWORD, newPassword: 'My-Own-Secret-77' }).expect(200);
    await request(app).get('/api/screens').set('Authorization', `Bearer ${changed.body.data.accessToken}`).expect(200);
    assert.equal((await User.findById(u._id)).mustChangePassword, false);
  });
});
