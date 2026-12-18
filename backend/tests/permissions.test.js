// Pure unit tests — no database or HTTP.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { ROLE_VALUES } from '../src/config/constants.js';
import { PERMISSIONS as P, hasPermission, permissionsFor } from '../src/config/permissions.js';
import { checkPassword } from '../src/utils/passwordPolicy.js';

describe('permission matrix', () => {
  it('every role has an entry', () => {
    for (const role of ROLE_VALUES) assert.ok(permissionsFor(role).length > 0, role);
  });

  it('super admin has every permission', () => {
    for (const p of Object.values(P)) assert.equal(hasPermission('super_admin', p), true, p);
  });

  it('principal approves and authorizes emergencies but cannot publish or manage users', () => {
    assert.equal(hasPermission('principal', P.ANN_APPROVE), true);
    assert.equal(hasPermission('principal', P.EMERGENCY_AUTHORIZE), true);
    assert.equal(hasPermission('principal', P.REPORTS_READ), true);
    assert.equal(hasPermission('principal', P.SCREENS_READ), true);
    assert.equal(hasPermission('principal', P.ANN_PUBLISH), false);
    assert.equal(hasPermission('principal', P.USERS_MANAGE), false);
  });

  it('staff creates, edits own drafts and submits, but cannot approve or publish', () => {
    for (const p of [P.ANN_CREATE, P.ANN_EDIT_OWN_DRAFT, P.ANN_SUBMIT, P.ANN_READ_OWN]) assert.equal(hasPermission('staff', p), true, p);
    for (const p of [P.ANN_APPROVE, P.ANN_PUBLISH, P.USERS_READ, P.SCREENS_MANAGE]) assert.equal(hasPermission('staff', p), false, p);
  });

  it('LED operator publishes and monitors screens, but cannot approve', () => {
    assert.equal(hasPermission('led_operator', P.ANN_PUBLISH), true);
    assert.equal(hasPermission('led_operator', P.SCREENS_MONITOR), true);
    assert.equal(hasPermission('led_operator', P.ANN_APPROVE), false);
    assert.equal(hasPermission('led_operator', P.ANN_CREATE), false);
  });

  it('viewer can only read published announcements', () => {
    assert.deepEqual(permissionsFor('viewer'), [P.ANN_READ_PUBLISHED]);
  });

  it('unknown roles get nothing', () => {
    assert.equal(hasPermission('hacker', P.ANN_READ_PUBLISHED), false);
    assert.deepEqual(permissionsFor(undefined), []);
  });
});

describe('password policy', () => {
  it('accepts a strong password', () => {
    assert.deepEqual(checkPassword('Campus-Test-2026'), []);
  });

  it('rejects short, letter-only, digit-only and common passwords', () => {
    assert.ok(checkPassword('Ab1').length > 0);
    assert.ok(checkPassword('abcdefghijkl').some((m) => /number/.test(m)));
    assert.ok(checkPassword('123456789012').some((m) => /letter/.test(m)));
    assert.ok(checkPassword('Password123').some((m) => /common/.test(m)));
  });

  it('rejects passwords containing the email name or first name', () => {
    assert.ok(checkPassword('ravikumar2026x', { email: 'ravikumar@college.edu' }).length > 0);
    assert.ok(checkPassword('Teja-is-great-1', { name: 'Teja Reddy' }).length > 0);
  });

  it('rejects passwords over 72 bytes (bcrypt limit)', () => {
    assert.ok(checkPassword(`A1${'x'.repeat(80)}`).some((m) => /72/.test(m)));
  });
});
