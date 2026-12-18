#!/usr/bin/env node
/**
 * Phase 6 LIVE check against a RUNNING backend (real MongoDB, real worker, real Socket.IO).
 * Unlike the automated tests (which drive the worker with a chosen clock), this waits for the
 * real background worker: a schedule must start by itself, and an emergency alert must expire
 * by itself (~1–2 minutes in total).
 *
 *   $env:VERIFY_API='http://localhost:5000'; $env:SEED_DEMO_PASSWORD='…'
 *   node scripts/verify-phase6-live.js
 *
 * Needs: `npm run migrate:phase6`, `npm run seed`, `npm run seed:demo-users`, backend running.
 * Creates announcements/schedules/alerts titled "[verify-phase6 …]" and cancels them at the end.
 * No physical hardware is contacted.
 */
import { io } from 'socket.io-client';

const BASE = (process.env.VERIFY_API || 'http://localhost:5000').replace(/\/api\/?$/, '').replace(/\/$/, '');
const API = `${BASE}/api`;
const PW = process.env.SEED_DEMO_PASSWORD;
const TZ = process.env.COLLEGE_TIMEZONE || 'Asia/Kolkata';
const STAMP = new Date().toISOString().slice(11, 19).replace(/:/g, '');
const TAG = `[verify-phase6 ${STAMP}]`;

let failures = 0;
const green = (x) => `\x1b[32m${x}\x1b[0m`;
const red = (x) => `\x1b[31m${x}\x1b[0m`;
const cyan = (x) => `\x1b[36m${x}\x1b[0m`;
const pass = (m) => console.log(`  ${green('[PASS]')} ${m}`);
const fail = (m) => {
  failures += 1;
  console.log(`  ${red('[FAIL]')} ${m}`);
};
const check = (label, cond, detail = '') => (cond ? pass(label) : fail(`${label} ${detail}`));
const section = (t) => console.log(`\n${cyan(t)}`);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const sockets = [];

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
const code = (r) => r.body?.error?.code || '';
const expect = (label, r, status, errCode) =>
  check(`${label} -> ${status}${errCode ? ` ${errCode}` : ''}`, r.status === status && (!errCode || code(r) === errCode), `(got ${r.status} ${code(r)} ${r.body?.error?.message || ''})`);

/** College wall clock of an instant: { ymd, hhmm }. */
function wall(date) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(date).map((x) => [x.type, x.value]));
  return { ymd: `${p.year}-${p.month}-${p.day}`, hhmm: `${p.hour}:${p.minute}` };
}
const inMin = (n) => new Date(Date.now() + n * 60_000);
const iso = (d) => d.toISOString();

function openDisplay(slug) {
  const sock = io(`${BASE}/display`, { auth: { screen: slug }, transports: ['websocket'], reconnection: false, forceNew: true });
  sockets.push(sock);
  sock.received = [];
  sock.on('display:content', (item, ack) => {
    sock.received.push(item);
    ack({ accepted: true, rendered: true, receiver: 'verify-phase6-live' });
  });
  return sock;
}
const feed = async (slug) => (await call('GET', `/display/screens/${slug}`)).body?.data;
async function until(label, fn, { timeoutMs, everyMs = 2000 }) {
  const end = Date.now() + timeoutMs;
  let last;
  while (Date.now() < end) {
    last = await fn();
    if (last) return last;
    process.stdout.write('.');
    await wait(everyMs);
  }
  process.stdout.write('\n');
  fail(`${label} (timed out after ${Math.round(timeoutMs / 1000)} s)`);
  return null;
}

async function main() {
  if (!PW) {
    console.error('Set SEED_DEMO_PASSWORD.');
    process.exit(2);
  }
  section('0. Backend and accounts');
  const h = await call('GET', '/health');
  if (h.status !== 200 || h.body?.data?.database !== 'connected') {
    fail(`backend/database not ready at ${API} (status ${h.status})`);
    process.exit(1);
  }
  pass('backend and database are up');
  const tok = {};
  for (const [k, email] of Object.entries({ staff: 'staff@college.local', principal: 'principal@college.local', operator: 'operator@college.local', viewer: 'viewer@college.local', approver: 'approver.admin@college.local' })) {
    const r = await call('POST', '/auth/login', { body: { email, password: PW } });
    if (r.status !== 200) {
      fail(`${k} login (${r.status}) — run "npm run seed:demo-users"`);
      process.exit(1);
    }
    tok[k] = r.body.data.accessToken;
  }
  pass('signed in: staff, principal, operator, viewer, approver.admin');

  const screens = (await call('GET', '/screens?limit=100&integrationMode=simulated', { token: tok.operator })).body?.data || [];
  const gate = screens.find((x) => x.slug === 'main-gate');
  const cse = screens.find((x) => x.slug === 'cse');
  if (!gate || !cse) {
    fail('seeded screens main-gate / cse not found — run "npm run seed"');
    process.exit(1);
  }
  const pageGate = openDisplay('main-gate');
  const pageCse = openDisplay('cse');
  await wait(800);
  check('display pages main-gate and cse connected', pageGate.connected && pageCse.connected);

  section('1. An approved announcement');
  const created = await call('POST', '/announcements', {
    token: tok.staff,
    body: { title: `${TAG} Scheduled notice`, category: 'general', content: { text: 'Phase 6 scheduled message' }, targetScreens: [gate._id, cse._id], startAt: iso(inMin(-5)), endAt: iso(inMin(180)) },
  });
  expect('staff creates an announcement', created, 201);
  const annId = created.body?.data?._id;
  await call('POST', `/announcements/${annId}/submit`, { token: tok.staff });
  expect('principal approves it', await call('POST', `/approvals/${annId}/approve`, { token: tok.principal, body: {} }), 200);

  section('2. Scheduling rules and permissions');
  const s = wall(inMin(-2));
  const e = wall(inMin(12));
  const body = { announcementId: annId, screenIds: [gate._id, cse._id], startDate: s.ymd, startTime: s.hhmm, endDate: e.ymd, endTime: e.hhmm };
  expect('staff cannot schedule', await call('POST', '/schedules', { token: tok.staff, body }), 403);
  expect('viewer cannot see schedules', await call('GET', '/schedules', { token: tok.viewer }), 403);
  const tomorrow = wall(inMin(24 * 60));
  const outside = await call('POST', '/schedules', { token: tok.operator, body: { ...body, startDate: tomorrow.ymd, endDate: tomorrow.ymd, startTime: '09:00', endTime: '10:00' } });
  check('outside the approved window is refused', outside.status === 400 && ['OUTSIDE_APPROVED_WINDOW', 'SCHEDULE_IN_PAST'].includes(code(outside)), `(got ${outside.status} ${code(outside)})`);

  section('3. Automatic activation by the real background worker');
  const sc = await call('POST', '/schedules', { token: tok.operator, body });
  expect('operator creates a schedule that is due now', sc, 201);
  const schedId = sc.body?.data?._id;
  process.stdout.write('  waiting for the worker');
  const active = await until('schedule activated by the worker', async () => {
    const d = (await call('GET', `/schedules/${schedId}`, { token: tok.operator })).body?.data;
    return d?.runs?.some((r) => r.status === 'active') ? d : null;
  }, { timeoutMs: 30_000 });
  if (active) {
    process.stdout.write('\n');
    pass('the worker activated the occurrence on its own');
    const states = active.deliveries.map((d) => d.state);
    check('deliveries confirmed by the display pages (simulated)', states.length >= 2 && states.every((x) => x === 'display_confirmed') && active.deliveries.every((d) => d.isSimulated), JSON.stringify(states));
    check('display page received the scheduled item', pageGate.received.some((i) => i.scheduleId === schedId && i.source === 'schedule'));
  }
  const clash = await call('POST', '/schedules', { token: tok.operator, body });
  expect('an overlapping schedule on the same screens is refused', clash, 409, 'SCHEDULE_CONFLICT');

  section('4. Emergency authorisation');
  const alert = await call('POST', '/emergency', { token: tok.principal, body: { title: `${TAG} Fire drill`, message: 'Leave the building by the nearest exit', severity: 'high', targetScreens: [gate._id, cse._id], endAt: iso(inMin(8)) } });
  expect('principal creates a HIGH alert', alert, 201);
  const aid = alert.body?.data?._id;
  expect('staff cannot create alerts', await call('POST', '/emergency', { token: tok.staff, body: { title: 'x', message: 'xyz', severity: 'low', targetScreens: [gate._id], endAt: iso(inMin(5)) } }), 403);
  expect('viewer cannot read alerts', await call('GET', '/emergency', { token: tok.viewer }), 403);
  expect('publishing before authorisation', await call('POST', `/emergency/${aid}/publish`, { token: tok.operator }), 409, 'NOT_APPROVED');
  expect('creator self-approving a non-critical alert', await call('POST', `/emergency/${aid}/approve`, { token: tok.principal, body: {} }), 403, 'SELF_APPROVAL_NOT_ALLOWED');
  expect('operator cannot authorise', await call('POST', `/emergency/${aid}/approve`, { token: tok.operator, body: {} }), 403);
  expect('authorised Super Admin authorises', await call('POST', `/emergency/${aid}/approve`, { token: tok.approver, body: { comment: 'verified' } }), 200);
  expect('viewer cannot publish', await call('POST', `/emergency/${aid}/publish`, { token: tok.viewer }), 403);

  section('5. Priority override and restore');
  const pub = await call('POST', `/emergency/${aid}/publish`, { token: tok.operator });
  expect('operator publishes the alert', pub, 200);
  check('alert deliveries confirmed (simulated, not physical)', (pub.body?.data?.deliveries || []).every((d) => d.state === 'display_confirmed' && /simulated/i.test(d.stateLabel)));
  let f = await feed('main-gate');
  check('main-gate shows ONLY the alert', f?.emergencyOverride === true && f.nowPlayingIds.length === 1);
  const stillThere = (await call('GET', `/schedules/${schedId}`, { token: tok.operator })).body?.data;
  check('the schedule was not destroyed', stillThere?.status === 'active');
  expect('operator cancels the alert', await call('POST', `/emergency/${aid}/cancel`, { token: tok.operator, body: { reason: 'Drill finished' } }), 200);
  f = await feed('main-gate');
  check('main-gate shows the scheduled content again', f?.emergencyOverride === false && f.playlist.some((p) => p.scheduleId === schedId && f.nowPlayingIds.includes(p.id)));

  section('6. Automatic emergency expiry by the worker (~70 s)');
  const crit = await call('POST', '/emergency', { token: tok.principal, body: { title: `${TAG} Critical test`, message: 'Test alert — expires by itself', severity: 'critical', targetScreens: [cse._id], endAt: iso(new Date(Date.now() + 65_000)), approveAndPublish: true } });
  expect('principal self-authorises and publishes a CRITICAL alert in one step', crit, 201);
  check('it is live at once', crit.body?.data?.status === 'active');
  process.stdout.write('  waiting for expiry');
  const expired = await until('alert expired by the worker', async () => ((await call('GET', `/emergency/${crit.body?.data?._id}`, { token: tok.operator })).body?.data?.status === 'expired' ? true : null), { timeoutMs: 110_000, everyMs: 3000 });
  if (expired) {
    process.stdout.write('\n');
    pass('the worker expired the alert on time');
    f = await feed('cse');
    check('cse is back to its scheduled content', f?.emergencyOverride === false && f.playlist.some((p) => p.scheduleId === schedId));
  }

  section('7. Edit, cancel and history');
  const later = wall(inMin(20));
  const edited = await call('PUT', `/schedules/${schedId}`, { token: tok.operator, body: { endDate: later.ymd, endTime: later.hhmm } });
  expect('operator edits the schedule (new revision)', edited, 200);
  check('revision increased', edited.body?.data?.revision === 2);
  expect('operator cancels the schedule', await call('DELETE', `/schedules/${schedId}`, { token: tok.operator, body: { reason: 'verify-phase6 cleanup' } }), 200);
  const detail = (await call('GET', `/schedules/${schedId}`, { token: tok.operator })).body?.data;
  check('history keeps created → updated → cancelled', ['created', 'updated', 'cancelled'].every((a) => detail?.changes?.some((c) => c.action === a)));
  f = await feed('main-gate');
  check('cancelled schedule left the screen', !f?.playlist?.some((p) => p.scheduleId === schedId));
  const hist = await call('GET', '/emergency?search=verify-phase6', { token: tok.operator });
  check('alert history lists both test alerts', (hist.body?.data || []).filter((a) => a.title.includes(STAMP)).length === 2);

  for (const x of sockets) x.disconnect();
  console.log(failures ? red(`\n${failures} check(s) FAILED`) : green('\nAll Phase 6 live checks passed'));
  process.exit(failures ? 1 : 0);
}

main().catch((err) => {
  console.error(red(`Unexpected error: ${err.stack || err.message}`));
  for (const x of sockets) x.disconnect();
  process.exit(1);
});
