#!/usr/bin/env node
/**
 * Phase 10 LIVE check against a RUNNING backend (real MongoDB).
 *
 *   $env:VERIFY_API='http://localhost:5000'; $env:SEED_DEMO_PASSWORD='…'
 *   node scripts/verify-phase10-live.js
 *
 * Checks the mobile API, role access, preferences and device-registration validation using the
 * demo accounts (npm run seed:demo-users creates student@, student.ece@ and hod@college.local).
 * It changes only reversible per-user state (one saved flag and one preference, both restored)
 * and never registers a real device or sends a push notification.
 */
const BASE = (process.env.VERIFY_API || 'http://localhost:5000').replace(/\/api\/?$/, '').replace(/\/$/, '');
const API = `${BASE}/api`;
const PW = process.env.SEED_DEMO_PASSWORD;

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
const code = (r) => r.body?.error?.code || '';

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
const expect = (label, r, status, errCode) =>
  check(`${label} -> ${status}${errCode ? ` ${errCode}` : ''}`, r.status === status && (!errCode || code(r) === errCode), `(got ${r.status} ${code(r)} ${r.body?.error?.message || ''})`);

async function main() {
  console.log(`Phase 10 live verification against ${API}`);
  if (!PW) {
    console.log(c(31, 'Set SEED_DEMO_PASSWORD (the password used by "npm run seed:demo-users").'));
    process.exit(2);
  }
  if ((await call('GET', '/health')).status !== 200) {
    console.log(c(31, 'Backend not reachable. Start it first.'));
    process.exit(2);
  }

  section('Sign in (demo accounts)');
  const t = {};
  const users = { student: 'student@college.local', studentEce: 'student.ece@college.local', hod: 'hod@college.local', staff: 'staff@college.local', principal: 'principal@college.local', operator: 'operator@college.local' };
  for (const [k, email] of Object.entries(users)) {
    const r = await call('POST', '/auth/login', { body: { email, password: PW } });
    if (r.status === 200) t[k] = r.body.data.accessToken;
    check(`${k} signed in`, Boolean(t[k]), `(${r.status} — run "npm run seed:demo-users" again: Phase 10 adds student and HOD accounts)`);
  }
  if (!t.student) process.exit(1);

  section('1. Unauthorized and forbidden requests');
  for (const [m, p] of [['GET', '/mobile/dashboard'], ['GET', '/mobile/announcements'], ['GET', '/notifications/preferences'], ['POST', '/notifications/register-device']]) {
    expect(`no session: ${m} ${p}`, await call(m, p, { body: m === 'POST' ? {} : undefined }), 401);
  }
  expect('student: LED summary', await call('GET', '/led/summary', { token: t.student }), 403);
  expect('student: create announcement', await call('POST', '/announcements', { token: t.student, body: { title: 'x' } }), 403);
  expect('student: approvals', await call('GET', '/approvals/pending', { token: t.student }), 403);

  section('2. Student dashboard and feed');
  const dash = await call('GET', '/mobile/dashboard', { token: t.student });
  expect('dashboard', dash, 200);
  const d = dash.body?.data || {};
  check('dashboard has servedAt, counts and a LIVE emergency list', Boolean(d.servedAt && d.counts && Array.isArray(d.emergencies)));
  check('students get no management widgets', Object.keys(d.widgets || {}).length === 0);
  const feed = await call('GET', '/mobile/announcements', { token: t.student });
  expect('feed (for me)', feed, 200);
  const items = feed.body?.data || [];
  check('no staff-only announcements in a student feed', items.every((a) => a.audience !== 'staff'));
  info(`${items.length} announcement(s) for the student; total ${feed.body?.meta?.total ?? '?'}`);
  expect('invalid filter refused', await call('GET', '/mobile/announcements?limit=999', { token: t.student }), 400);

  if (items[0]) {
    const a = items[0];
    expect('details', await call('GET', `/mobile/announcements/${a._id}`, { token: t.student }), 200);
    const wasSaved = a.isSaved;
    expect('save', await call('PUT', `/mobile/announcements/${a._id}/state`, { token: t.student, body: { saved: true } }), 200);
    const saved = await call('GET', '/mobile/announcements?saved=true', { token: t.student });
    check('appears in Saved', (saved.body?.data || []).some((x) => x._id === a._id));
    expect('restore saved flag', await call('PUT', `/mobile/announcements/${a._id}/state`, { token: t.student, body: { saved: wasSaved } }), 200);
  } else {
    info('No published announcements yet: publish one (Phase 5) to test details and saving.');
  }

  section('3. Notification preferences and devices');
  const prefs = await call('GET', '/notifications/preferences', { token: t.student });
  expect('preferences', prefs, 200);
  const before = prefs.body?.data?.preferences?.topics?.placements;
  expect('emergency alerts cannot be switched off', await call('PUT', '/notifications/preferences', { token: t.student, body: { topics: { emergency: false } } }), 400, 'TOPIC_LOCKED');
  expect('unknown preference refused', await call('PUT', '/notifications/preferences', { token: t.student, body: { role: 'super_admin' } }), 400);
  expect('switch placements', await call('PUT', '/notifications/preferences', { token: t.student, body: { topics: { placements: !before } } }), 200);
  expect('restore placements', await call('PUT', '/notifications/preferences', { token: t.student, body: { topics: { placements: before } } }), 200);
  const cfg = await call('GET', '/notifications/push-config', { token: t.student });
  expect('push config', cfg, 200);
  info(`push provider: ${cfg.body?.data?.provider}${cfg.body?.data?.simulated ? ' (development: nothing is sent)' : ''}`);
  const bad = { subscription: { endpoint: 'https://evil.example/push/1', keys: { p256dh: `B${'A'.repeat(86)}`, auth: 'A'.repeat(22) } } };
  const reg = await call('POST', '/notifications/register-device', { token: t.student, body: bad });
  check('a subscription to an unknown push host is refused', reg.status === 400 || (reg.status === 503 && code(reg) === 'PUSH_NOT_CONFIGURED'), `(got ${reg.status} ${code(reg)})`);
  expect('own device list', await call('GET', '/notifications/devices', { token: t.student }), 200);
  expect('notification history', await call('GET', '/notifications?topic=emergency', { token: t.student }), 200);

  section('4. Roles');
  if (t.hod) {
    const dept = await call('GET', '/announcements?department=mine', { token: t.hod });
    expect('HOD: department announcements', dept, 200);
    const pending = (dept.body?.data || []).find((a) => a.status === 'pending');
    if (pending) expect('HOD cannot approve', await call('POST', `/approvals/${pending._id}/approve`, { token: t.hod, body: {} }), 403);
    else info('No pending department announcement to try approving (HOD approval refusal is covered by tests/mobile.test.js).');
  }
  if (t.staff) check('staff: "mine" widget', Boolean((await call('GET', '/mobile/dashboard', { token: t.staff })).body?.data?.widgets?.mine));
  if (t.principal) check('principal: approvals widget', Boolean((await call('GET', '/mobile/dashboard', { token: t.principal })).body?.data?.widgets?.approvals));
  if (t.operator) check('operator: LED widget (simulator mode reported)', typeof (await call('GET', '/mobile/dashboard', { token: t.operator })).body?.data?.widgets?.led?.simulatorMode === 'boolean');

  console.log(failures ? c(31, `\n${failures} check(s) failed`) : c(32, '\nAll Phase 10 live checks passed'));
  process.exit(failures ? 1 : 0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
