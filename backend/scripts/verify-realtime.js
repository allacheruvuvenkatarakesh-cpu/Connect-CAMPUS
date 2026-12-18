/**
 * Live-notification check against the RUNNING backend (used by verify-phase4.ps1).
 *   staff submits → principal receives "notification:new" + "announcement:submitted"
 *   principal approves → staff receives "notification:new" (approved) + "announcement:approved"
 *   principal rejects → staff receives "notification:new" (rejected) + "announcement:rejected"
 * Env: API_URL (default http://localhost:5000/api), DEMO_PASSWORD (required)
 * Usage: node scripts/verify-realtime.js
 */
import { io } from 'socket.io-client';

const API = process.env.API_URL || 'http://localhost:5000/api';
const ORIGIN = new URL(API).origin;
const PASSWORD = process.env.DEMO_PASSWORD;
let failures = 0;

const pass = (m) => console.log(`  \x1b[32m[PASS]\x1b[0m ${m}`);
const fail = (m) => {
  failures += 1;
  console.log(`  \x1b[31m[FAIL]\x1b[0m ${m}`);
};

async function call(method, path, token, body) {
  const res = await fetch(`${API}${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'XMLHttpRequest', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`${method} ${path} → ${res.status} ${json?.error?.code || ''} ${json?.error?.message || ''}`);
  return json.data;
}

const login = async (email) => (await call('POST', '/auth/login', null, { email, password: PASSWORD })).accessToken;

function connect(token) {
  return new Promise((resolve, reject) => {
    const s = io(ORIGIN, { auth: { token }, transports: ['websocket'], reconnection: false, forceNew: true });
    s.once('session:ready', () => resolve(s));
    s.once('connect_error', (e) => reject(new Error(`socket refused: ${e?.data?.code || e.message}`)));
  });
}

function waitFor(socket, event, predicate, label, ms = 5000) {
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      socket.off(event, handler);
      fail(`${label} (no "${event}" within ${ms / 1000}s)`);
      resolve(null);
    }, ms);
    function handler(p) {
      if (!predicate(p)) return;
      clearTimeout(timer);
      socket.off(event, handler);
      pass(label);
      resolve(p);
    }
    socket.on(event, handler);
  });
}

function ist(hours) {
  const d = new Date(Date.now() + (hours + 5.5) * 3600e3);
  return d.toISOString().slice(0, 16);
}

async function main() {
  if (!PASSWORD) throw new Error('Set DEMO_PASSWORD');
  console.log('\nLive notifications (Socket.IO)');
  const [staffT, principalT] = await Promise.all([login('staff@college.local'), login('principal@college.local')]);

  try {
    const bad = io(ORIGIN, { auth: { token: 'invalid' }, transports: ['websocket'], reconnection: false, forceNew: true });
    await new Promise((resolve) => bad.once('connect_error', (e) => (e?.data?.code === 'INVALID_TOKEN' ? pass('Invalid token refused') : fail(`unexpected ${e?.data?.code}`), resolve())));
    bad.close();
  } catch (e) {
    fail(e.message);
  }

  const [staff, principal] = await Promise.all([connect(staffT), connect(principalT)]);
  pass('Staff and Principal sockets connected');

  const screens = await call('GET', '/screens?assignable=true&limit=50', staffT);
  const target = screens.find((s) => s.code === 'CSE-DEPT') || screens[0];
  const stamp = Date.now().toString().slice(-6);
  const make = async (n) => {
    const a = await call('POST', '/announcements', staffT, {
      title: `[verify-realtime ${stamp}] ${n}`,
      content: { text: `Realtime check ${n}` },
      category: 'general',
      targetScreens: [target._id],
      startAt: ist(1),
      endAt: ist(48),
    });
    return a;
  };

  // 1. submit → principal
  const a1 = await make('approve-me');
  const gotNote = waitFor(principal, 'notification:new', (n) => n.entityId === a1._id && n.type === 'announcement_submitted', 'Principal got live "awaiting approval" notification');
  const gotEvt = waitFor(principal, 'announcement:submitted', (e) => e.id === a1._id, 'Principal got live "announcement:submitted" event');
  await call('POST', `/announcements/${a1._id}/submit`, staffT);
  await Promise.all([gotNote, gotEvt]);

  // 2. approve → staff
  const okNote = waitFor(staff, 'notification:new', (n) => n.entityId === a1._id && n.type === 'announcement_approved', 'Staff got live "approved" notification');
  const okEvt = waitFor(staff, 'announcement:approved', (e) => e.id === a1._id, 'Staff got live "announcement:approved" event');
  await call('POST', `/approvals/${a1._id}/approve`, principalT, { comment: 'Realtime check' });
  await Promise.all([okNote, okEvt]);

  // 3. reject → staff
  const a2 = await make('reject-me');
  await call('POST', `/announcements/${a2._id}/submit`, staffT);
  const noNote = waitFor(staff, 'notification:new', (n) => n.entityId === a2._id && n.type === 'announcement_rejected', 'Staff got live "rejected" notification');
  const noEvt = waitFor(staff, 'announcement:rejected', (e) => e.id === a2._id && /Realtime/.test(e.reason), 'Staff got live "announcement:rejected" event with reason');
  await call('POST', `/approvals/${a2._id}/reject`, principalT, { reason: 'Realtime check rejection' });
  await Promise.all([noNote, noEvt]);

  staff.close();
  principal.close();
}

main()
  .catch((err) => fail(err.message))
  .finally(() => {
    console.log(failures ? `\n${failures} REALTIME CHECK(S) FAILED` : '\nALL REALTIME CHECKS PASSED');
    process.exit(failures ? 1 : 0);
  });
