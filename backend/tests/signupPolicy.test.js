// Student self sign-up rules (pure) + the public endpoint's guards without a database.
import assert from 'node:assert/strict';
import http from 'node:http';
import { after, before, describe, it } from 'node:test';
import { emailDomainAllowed, parseDomains } from '../src/services/signupPolicy.js';
import { registerSchema } from '../src/validation/authSchemas.js';

describe('college email domains', () => {
  it('parses a configured list', () => {
    assert.deepEqual(parseDomains(' College.edu, @mail.college.edu ,bad, ,x'), ['college.edu', 'mail.college.edu']);
  });
  it('only exact allowed domains, no look-alikes', () => {
    const d = ['college.edu'];
    assert.equal(emailDomainAllowed('asha@college.edu', d), true);
    assert.equal(emailDomainAllowed('ASHA@College.EDU', d), true);
    for (const bad of ['asha@evilcollege.edu', 'asha@college.edu.evil.com', 'asha@sub.college.edu', 'asha@gmail.com', 'college.edu', '@college.edu', '', null]) {
      assert.equal(emailDomainAllowed(bad, d), false, String(bad));
    }
  });
});

describe('sign-up request schema', () => {
  it('never accepts a role or other fields from the client', () => {
    const r = registerSchema.safeParse({ name: 'Asha', email: 'asha@college.edu', password: 'x', role: 'super_admin' });
    assert.equal(r.success, false);
    assert.ok(registerSchema.safeParse({ name: 'Asha', email: 'asha@college.edu', password: 'x' }).success);
    assert.equal(registerSchema.safeParse({ name: 'Asha', email: 'asha@college.edu', password: 'x', department: 'nope' }).success, false);
  });
});

describe('endpoint without a database', () => {
  let server;
  let base;
  before(async () => {
    const { createApp } = await import('../src/app.js');
    server = http.createServer(createApp());
    await new Promise((r) => server.listen(0, '127.0.0.1', r));
    base = `http://127.0.0.1:${server.address().port}/api/auth`;
  });
  after(() => server.close());
  it('signup routes exist and answer 503 while the database is down (not 404)', async () => {
    assert.equal((await fetch(`${base}/signup-config`)).status, 503);
    const r = await fetch(`${base}/signup`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' });
    assert.equal(r.status, 503);
  });
});
