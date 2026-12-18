#!/usr/bin/env node
/**
 * Phase 9 LIVE check against a RUNNING backend (real MongoDB). SIMULATED screens only.
 *
 *   $env:VERIFY_API='http://localhost:5000'; $env:SEED_DEMO_PASSWORD='…'
 *   node scripts/verify-phase9-live.js
 *
 * Checks permissions, the operator summary, hardware discovery (read, validation, and one
 * note written to and then removed from a simulated screen), gateway status, the LED jobs API
 * with duplicate prevention (one approved test announcement sent to ONE SIMULATED screen) and
 * the retry rules. It never contacts a physical controller, never sends to a hardware-mode
 * screen and never runs a gateway connection test against a real gateway.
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

function ist(hours) {
  return new Date(Date.now() + (hours + 5.5) * 3600e3).toISOString().slice(0, 16);
}

async function main() {
  console.log(`Phase 9 live verification against ${API} (simulated screens only)`);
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
  const users = { admin: 'approver.admin@college.local', principal: 'principal@college.local', operator: 'operator@college.local', staff: 'staff@college.local', viewer: 'viewer@college.local' };
  for (const [k, email] of Object.entries(users)) {
    const r = await call('POST', '/auth/login', { body: { email, password: PW } });
    if (r.status === 200) t[k] = r.body.data.accessToken;
    check(`${k} signed in`, Boolean(t[k]), `(${r.status} — run "npm run seed:demo-users")`);
  }
  if (!t.operator || !t.admin) process.exit(1);

  section('1. Permissions');
  expect('no token: LED summary', await call('GET', '/led/summary'), 401);
  if (t.viewer) expect('viewer: LED jobs', await call('GET', '/led/jobs', { token: t.viewer }), 403);
  if (t.staff) expect('staff: create LED job', await call('POST', '/led/jobs', { token: t.staff, body: { announcementId: '0'.repeat(24), screenIds: ['0'.repeat(24)] } }), 403);

  section('2. Operator summary');
  const sum = await call('GET', '/led/summary', { token: t.operator });
  expect('operator: LED summary', sum, 200);
  const s = sum.body?.data || {};
  check('summary reports simulator mode honestly', typeof s.simulatorMode === 'boolean' && typeof s.realHardwareActive === 'boolean');
  info(`simulatorMode=${s.simulatorMode} realHardwareActive=${s.realHardwareActive} pendingJobs=${s.pendingJobs} gateways=${(s.gateways || []).length}`);
  if (s.realHardwareActive) info('A real (non-simulated) gateway adapter is reported. This script still sends only to simulated screens.');

  section('3. Hardware discovery (simulated screen)');
  const screens = (await call('GET', '/screens?limit=100&integrationMode=simulated', { token: t.operator })).body?.data || [];
  const screen = screens.find((x) => x.status !== 'disabled' && x.status !== 'maintenance') || screens[0];
  if (!screen) {
    fail('no simulated screen found (run "npm run seed")');
  } else {
    const hw = await call('GET', `/screens/${screen._id}/hardware`, { token: t.operator });
    expect(`read hardware profile of "${screen.name}"`, hw, 200);
    check('readiness is present and adapter is not allowed without documentation', hw.body?.data?.readiness && hw.body.data.readiness.adapterAllowed === false, JSON.stringify(hw.body?.data?.readiness?.readiness));
    if (t.principal) {
      expect('principal can read hardware', await call('GET', `/screens/${screen._id}/hardware`, { token: t.principal }), 200);
      expect('principal cannot edit hardware', await call('PUT', `/screens/${screen._id}/hardware`, { token: t.principal, body: { notes: 'x' } }), 403);
    }
    expect('invalid IP refused', await call('PUT', `/screens/${screen._id}/hardware`, { token: t.operator, body: { fields: { ipAddress: { value: '999.1.1.1', status: 'reported', source: 'manual_entry' } } } }), 400);
    expect('"verified" without a source refused', await call('PUT', `/screens/${screen._id}/hardware`, { token: t.operator, body: { fields: { model: { value: 'X', status: 'verified', source: '' } } } }), 400);
    const before = hw.body?.data?.profile?.notes || '';
    const w = await call('PUT', `/screens/${screen._id}/hardware`, { token: t.operator, body: { notes: `${before}\n[verify-phase9 ${STAMP}]`.trim() } });
    expect('operator saves a note', w, 200);
    expect('note restored', await call('PUT', `/screens/${screen._id}/hardware`, { token: t.operator, body: { notes: before } }), 200);
  }

  section('4. Gateways');
  for (const g of (s.gateways || []).slice(0, 3)) {
    const st = await call('GET', `/gateways/${g._id || g.id}/status`, { token: t.operator });
    expect(`status of gateway "${g.name}"`, st, 200);
    const d = st.body?.data || {};
    info(`"${g.name}": ${d.connectionStatus || d.status || '?'}${d.agent?.simulatedOnly ? ', SIMULATED adapters only' : ''}; last communication ${d.lastCommunicationAt || 'never'}`);
  }
  if (!(s.gateways || []).length) info('No gateway registered. Register one under Monitoring and start gateway-agent to see it here.');

  section('5. LED job on a SIMULATED screen (duplicate prevention, retry rules)');
  if (screen && t.staff && t.principal) {
    const created = await call('POST', '/announcements', {
      token: t.staff,
      body: { title: `[verify-phase9 ${STAMP}] gateway check`, category: 'general', content: { text: `Phase 9 simulated check ${STAMP}` }, targetScreens: [screen._id], startAt: ist(-0.05), endAt: ist(2) },
    });
    expect('staff creates a test announcement', created, 201);
    const annId = created.body?.data?._id;
    if (annId) {
      await call('POST', `/announcements/${annId}/submit`, { token: t.staff });
      const draftJob = await call('POST', '/led/jobs', { token: t.operator, body: { announcementId: annId, screenIds: [screen._id] } });
      check('unapproved announcement refused', draftJob.status === 409 || draftJob.status === 400, `(got ${draftJob.status} ${code(draftJob)})`);
      const ap = await call('POST', `/approvals/${annId}/approve`, { token: t.principal, body: { comment: 'verify-phase9' } });
      expect('principal approves', ap, 200);
      const requestId = `verify9-${STAMP}-${Math.random().toString(36).slice(2, 8)}`;
      const job = await call('POST', '/led/jobs', { token: t.operator, body: { announcementId: annId, screenIds: [screen._id], requestId } });
      expect('operator sends to the simulated screen', job, 201);
      const jobId = job.body?.data?.jobs?.[0]?._id;
      const again = await call('POST', '/led/jobs', { token: t.operator, body: { announcementId: annId, screenIds: [screen._id], requestId } });
      check('same requestId returns the same job (no duplicate)', again.status === 200 && again.body?.data?.duplicate === true && again.body?.data?.jobs?.[0]?._id === jobId, `(got ${again.status})`);
      if (jobId) {
        await new Promise((r) => setTimeout(r, 1500));
        const d = (await call('GET', `/led/jobs/${jobId}`, { token: t.operator })).body?.data || {};
        info(`job state: ${d.state}; simulated=${d.isSimulated}`);
        check('job is labelled simulated', d.isSimulated === true);
        check('physical display NOT claimed', d.physicalDisplayConfirmed === false);
        if (!['failed', 'unknown'].includes(d.state)) expect('retry of a non-failed job refused', await call('POST', `/led/jobs/${jobId}/retry`, { token: t.operator }), 409);
      }
    }
  } else {
    info('Skipped: needs a simulated screen and the staff + principal demo users.');
  }

  console.log(failures ? c(31, `\n${failures} check(s) failed`) : c(32, '\nAll Phase 9 live checks passed'));
  process.exit(failures ? 1 : 0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
