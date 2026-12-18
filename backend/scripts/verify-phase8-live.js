#!/usr/bin/env node
/**
 * Phase 8 LIVE check against a RUNNING backend (real MongoDB) using a MOCK ERP connection.
 *
 *   $env:VERIFY_API='http://localhost:5000'; $env:SEED_DEMO_PASSWORD='…'
 *   node scripts/verify-phase8-live.js
 *
 * Creates a mock connection named "verify-phase8 <time>", tests and syncs it, previews a record,
 * creates ONE announcement draft (never submitted), checks permissions and finally archives the
 * connection. No real ERP and no LED hardware are contacted.
 */
const BASE = (process.env.VERIFY_API || 'http://localhost:5000').replace(/\/api\/?$/, '').replace(/\/$/, '');
const API = `${BASE}/api`;
const PW = process.env.SEED_DEMO_PASSWORD;
const STAMP = new Date().toISOString().slice(11, 19).replace(/:/g, '');

let failures = 0;
const c = (n, x) => `\x1b[${n}m${x}\x1b[0m`;
const pass = (m) => console.log(`  ${c(32, '[PASS]')} ${m}`);
const fail = (m) => {
  failures += 1;
  console.log(`  ${c(31, '[FAIL]')} ${m}`);
};
const info = (m) => console.log(`  ${c(33, '[INFO]')} ${m}`);
const check = (label, cond, detail = '') => (cond ? pass(label) : fail(`${label} ${detail}`));
const section = (t) => console.log(`\n${c(36, t)}`);

async function call(method, path, { body, token } = {}) {
  const headers = { 'X-Requested-With': 'XMLHttpRequest' };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  try {
    const res = await fetch(`${API}${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
    let json = null;
    try {
      json = await res.json();
    } catch {
      // not JSON
    }
    return { status: res.status, body: json };
  } catch (err) {
    return { status: 0, body: { error: { code: 'NETWORK', message: err.message } } };
  }
}
const expect = (label, r, status) => check(`${label} -> ${status}`, r.status === status, `(got ${r.status} ${r.body?.error?.code || ''} ${r.body?.error?.message || ''})`);

async function main() {
  console.log(`Phase 8 live verification against ${API}`);
  if (!PW) {
    console.log(c(31, 'Set SEED_DEMO_PASSWORD (the password used by "npm run seed:demo-users").'));
    process.exit(2);
  }
  if ((await call('GET', '/health')).status !== 200) {
    console.log(c(31, 'Backend not reachable. Start it first.'));
    process.exit(2);
  }

  section('Sign in');
  const t = {};
  for (const [k, email] of Object.entries({ admin: 'approver.admin@college.local', principal: 'principal@college.local', staff: 'staff@college.local' })) {
    const r = await call('POST', '/auth/login', { body: { email, password: PW } });
    if (r.status === 200) t[k] = r.body.data.accessToken;
    check(`${k} signed in`, Boolean(t[k]), `(${r.status} — run "npm run seed:demo-users")`);
  }
  if (!t.admin) process.exit(1);

  section('10. Permissions');
  expect('no token', await call('GET', '/erp/dashboard'), 401);
  if (t.staff) expect('staff cannot see ERP data', await call('GET', '/erp/dashboard', { token: t.staff }), 403);
  if (t.principal) {
    expect('principal can read the dashboard', await call('GET', '/erp/dashboard', { token: t.principal }), 200);
    expect('principal cannot create connections', await call('POST', '/erp/connections', { token: t.principal, body: { name: 'x', mode: 'mock' } }), 403);
  }

  section('Connection (MOCK sample data)');
  const created = await call('POST', '/erp/connections', { token: t.admin, body: { name: `verify-phase8 ${STAMP}`, mode: 'mock' } });
  expect('create mock connection', created, 201);
  const id = created.body?.data?._id;
  if (!id) return;
  const test = await call('POST', '/erp/test-connection', { token: t.admin, body: { connectionId: id } });
  expect('test connection', test, 200);
  check('mock is never reported as a verified live ERP', test.body?.data?.ok === true && test.body?.data?.verifiedLive === false);

  section('4, 6, 7. Manual sync, duplicates, invalid data');
  const s1 = await call('POST', '/erp/sync', { token: t.admin, body: { connectionId: id } });
  expect('sync', s1, 200);
  const k = s1.body?.data?.counts || {};
  info(`fetched ${k.fetched}, new ${k.created}, invalid ${k.invalid}, duplicates ${k.duplicates}`);
  check('invalid sample items were kept aside', k.invalid >= 3);
  check('duplicate sample item imported once', k.duplicates >= 1);
  const s2 = await call('POST', '/erp/sync', { token: t.admin, body: { connectionId: id } });
  check('second sync creates nothing new', s2.status === 200 && s2.body.data.counts.created === 0, JSON.stringify(s2.body?.data?.counts));

  section('8–9. Draft from a record (never published)');
  const recs = await call('GET', `/erp/imported-records?connection=${id}&type=holiday`, { token: t.admin });
  const rec = recs.body?.data?.find((r) => r.status !== 'invalid');
  check('holiday records imported', Boolean(rec));
  if (rec) {
    const prev = await call('GET', `/erp/records/${rec._id}`, { token: t.admin });
    expect('record preview', prev, 200);
    info(`draft title: ${prev.body?.data?.preview?.title}`);
    const d = await call('POST', `/erp/records/${rec._id}/create-announcement`, { token: t.admin, body: {} });
    expect('create draft', d, 201);
    check('draft status (not submitted, not published)', d.body?.data?.announcement?.status === 'draft');
    check('marked as MOCK', /^\[MOCK\]/.test(d.body?.data?.announcement?.title || ''));
    expect('second draft for the same record refused', await call('POST', `/erp/records/${rec._id}/create-announcement`, { token: t.admin, body: {} }), 409);
    info(`Draft ${d.body?.data?.announcement?._id} left in Drafts — delete it from Announcements when done.`);
  }

  section('Dashboard and history');
  const dash = await call('GET', '/erp/dashboard', { token: t.admin });
  expect('dashboard', dash, 200);
  check('recent logs present', dash.body?.data?.recentRuns?.length > 0);
  expect('sync history', await call('GET', `/erp/sync-history?connection=${id}`, { token: t.admin }), 200);

  section('3 & 11. Failure and recovery (simulated)');
  await call('PUT', `/erp/connections/${id}`, { token: t.admin, body: { mockScenario: 'server_error' } });
  expect('failing sync reports the failure', await call('POST', '/erp/sync', { token: t.admin, body: { connectionId: id } }), 502);
  await call('PUT', `/erp/connections/${id}`, { token: t.admin, body: { mockScenario: 'normal' } });
  const rec2 = await call('POST', '/erp/sync', { token: t.admin, body: { connectionId: id } });
  check('next sync recovers', rec2.status === 200 && rec2.body.data.status === 'success');

  section('Clean-up');
  expect('archive the test connection', await call('DELETE', `/erp/connections/${id}`, { token: t.admin }), 200);
}

main()
  .then(() => {
    console.log(failures ? c(31, `\n${failures} check(s) failed.`) : c(32, '\nAll Phase 8 live checks passed.'));
    process.exit(failures ? 1 : 0);
  })
  .catch((err) => {
    console.error(c(31, err.stack || err.message));
    process.exit(1);
  });
