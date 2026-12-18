// Phase 10 end-to-end checks + screenshots: the REAL production build (vite preview) in headless
// Chrome, emulating an Android phone. The backend API is MOCKED by request interception (no MongoDB
// needed); push messages are delivered to the REAL service worker through the Chrome DevTools
// Protocol (no push service needed). It does not replace a test on a physical phone.
//
// Run (from frontend/):
//   npm run build && npx vite preview --port 4173 --strictPort      (in one terminal)
//   npm install --no-save puppeteer                                  (once)
//   node e2e/phase10.e2e.mjs                                         (in another terminal)
// Optional: CHROME_PATH=<path to chrome>, E2E_OUT=<screenshot folder>
import fs from 'node:fs';
import { createRequire } from 'node:module';

const puppeteer = createRequire(import.meta.url)(process.env.PUPPETEER_MODULE || 'puppeteer');
const BASE = process.env.E2E_BASE || 'http://localhost:4173';
const OUT = process.env.E2E_OUT || 'e2e/screenshots';
fs.mkdirSync(OUT, { recursive: true });
const results = [];
const check = (name, cond, detail = '') => {
  results.push({ name, ok: Boolean(cond), detail });
  console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`);
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ------------------------------------------------------------------ mock data (shapes = backend DTOs)
const now = Date.now();
const iso = (mins) => new Date(now + mins * 60e3).toISOString();
const CSE = { _id: '65a000000000000000000c5e', name: 'Computer Science & Engineering', code: 'CSE' };
const ECE = { _id: '65a000000000000000000ece', name: 'Electronics & Communication', code: 'ECE' };
const PERMS = {
  student: ['announcements:read_published'],
  staff: ['dashboard:read', 'screens:read', 'simulator:view', 'announcements:read_published', 'announcements:read_own', 'announcements:create', 'announcements:edit_own_draft', 'announcements:submit', 'schedules:read', 'ai:use'],
  principal: ['dashboard:read', 'reports:read', 'audit:read', 'screens:read', 'screens:monitor', 'screens:target_any', 'simulator:view', 'announcements:read_published', 'announcements:read_approved', 'announcements:read_all', 'announcements:approve', 'emergency:create', 'emergency:authorize', 'schedules:read', 'emergency:read', 'emergency:publish', 'erp:read'],
  led_operator: ['dashboard:read', 'screens:read', 'screens:monitor', 'simulator:view', 'announcements:read_published', 'announcements:read_approved', 'announcements:publish', 'schedules:read', 'schedules:manage', 'emergency:read', 'emergency:publish', 'hardware:manage'],
};
const USERS = {
  student: { _id: '65a0000000000000000005a1', name: 'Asha Reddy', email: 'student@college.local', role: 'student', roleLabel: 'Student', department: CSE, preferredLanguage: 'en' },
  staff: { _id: '65a0000000000000000005a2', name: 'Ravi Kumar', email: 'staff@college.local', role: 'staff', roleLabel: 'Faculty / Staff', department: CSE, preferredLanguage: 'en' },
  principal: { _id: '65a0000000000000000005a3', name: 'Dr. Lakshmi Prasad', email: 'principal@college.local', role: 'principal', roleLabel: 'Principal', department: null, preferredLanguage: 'en' },
  led_operator: { _id: '65a0000000000000000005a4', name: 'Suresh Babu', email: 'operator@college.local', role: 'led_operator', roleLabel: 'LED Operator', department: null, preferredLanguage: 'en' },
};
const ann = (i, o) => ({
  _id: `65b0000000000000000000${String(i).padStart(2, '0')}`,
  title: 'Announcement',
  summary: '',
  te: null,
  category: 'general',
  priority: 'normal',
  isEmergency: false,
  audience: 'all',
  department: null,
  targetDepartments: [],
  status: 'published',
  publishedAt: iso(-i * 95),
  startAt: iso(-i * 95),
  endAt: iso(60 * 24 * 5),
  hasMedia: false,
  mediaType: null,
  isRead: i > 3,
  isSaved: i === 2 || i === 5,
  ...o,
});
const FEED = [
  ann(1, { title: 'Semester exam timetable published', summary: 'B.Tech III & V semester end exams start on 5 January. Hall tickets from 30 December at the exam cell.', te: { title: 'సెమిస్టర్ పరీక్షల టైమ్‌టేబుల్ విడుదల', summary: 'బి.టెక్ III & V సెమిస్టర్ పరీక్షలు జనవరి 5 నుండి. హాల్ టికెట్లు డిసెంబర్ 30 నుండి.' }, category: 'examination', priority: 'high', department: CSE }),
  ann(2, { title: 'Infosys campus drive — register by Friday', summary: 'Eligible: 2026 batch, CSE/ECE/EEE, 60% aggregate. Pre-placement talk in the seminar hall at 10 AM.', category: 'placements', audience: 'students' }),
  ann(3, { title: 'Sankranti holidays: 13–16 January', summary: 'The college remains closed for Sankranti. Classes resume on Saturday 17 January.', te: { title: 'సంక్రాంతి సెలవులు: జనవరి 13–16', summary: 'సంక్రాంతి సందర్భంగా కళాశాల మూసివేయబడుతుంది. తరగతులు జనవరి 17 శనివారం నుండి.' }, category: 'holidays' }),
  ann(4, { title: 'TechFest 2026 — call for project demos', summary: 'Submit your project abstract on the portal. Best demos win cash prizes and internship interviews.', category: 'college_events', mediaType: 'image', hasMedia: true }),
  ann(5, { title: 'CSE: lab records due before internals', summary: 'Submit completed lab records to your lab in-charge by 22 December.', category: 'department_notices', department: CSE }),
  ann(6, { title: 'Library timings extended during exams', summary: 'The central library stays open until 9 PM from 20 December to 20 January.', category: 'general' }),
];
const DETAIL = {
  ...FEED[0],
  isRead: true,
  description: 'Detailed timetable is available on the notice board and the exam cell website. Contact the exam cell for clashes.',
  text: 'B.Tech III & V semester end exams start on 5 January. Hall tickets from 30 December at the exam cell.',
  en: { title: FEED[0].title, description: '', text: 'B.Tech III & V semester end exams start on 5 January. Hall tickets from 30 December at the exam cell.' },
  te: { title: 'సెమిస్టర్ పరీక్షల టైమ్‌టేబుల్ విడుదల', description: '', text: 'బి.టెక్ III & V సెమిస్టర్ పరీక్షలు జనవరి 5 నుండి ప్రారంభం. హాల్ టికెట్లు డిసెంబర్ 30 నుండి పరీక్షల విభాగంలో.' },
  primaryLanguage: 'both',
  mediaUrl: null,
  author: 'Ravi Kumar',
  approvedBy: 'Dr. Lakshmi Prasad',
  approvedAt: iso(-200),
  delivery: null,
  servedAt: new Date().toISOString(),
};
const EMERGENCY = { _id: '65c000000000000000000e01', title: 'Fire drill — evacuate Block A now', message: 'Leave by the east staircase and assemble at the main ground. Do not use lifts.', severity: 'high', startAt: iso(-5), endAt: iso(25), live: true };
const dashboard = (role) => ({
  servedAt: new Date().toISOString(),
  user: { name: USERS[role].name, role, roleLabel: USERS[role].roleLabel },
  counts: { unreadAnnouncements: 3, unreadNotifications: role === 'student' ? 4 : 2, saved: 2 },
  latest: FEED.slice(0, 4),
  categories: { examination: 4, holidays: 2, placements: 3, college_events: 2, department_notices: 5, general: 6 },
  emergencies: state.emergency ? [EMERGENCY] : [],
  widgets:
    role === 'staff' ? { mine: { draft: 1, pending: 2, rejected: 1, published: 6 } }
    : role === 'principal' ? { approvals: { pending: 3, emergencyPending: 1 }, led: { simulatorMode: true, pendingJobs: 1, failed24h: 2, gatewaysOnline: 1, gatewaysTotal: 2, screens: 3 } }
    : role === 'led_operator' ? { led: { simulatorMode: true, pendingJobs: 1, failed24h: 2, gatewaysOnline: 1, gatewaysTotal: 2, screens: 3 } }
    : {},
});
const NOTES = [
  { _id: '65d000000000000000000001', type: 'emergency_alert', title: 'Fire drill — evacuate Block A now', message: 'Leave by the east staircase and assemble at the main ground.', link: '/m', topic: 'emergency', priority: 'emergency', isRead: false, createdAt: iso(-5), push: { status: 'sent', accepted: 2 } },
  { _id: '65d000000000000000000002', type: 'announcement_new', title: 'Semester exam timetable published', message: 'B.Tech III & V semester end exams start on 5 January.', link: `/m/announcements/${FEED[0]._id}`, topic: 'examination', priority: 'high', isRead: false, createdAt: iso(-95), push: { status: 'sent', accepted: 2 } },
  { _id: '65d000000000000000000003', type: 'announcement_new', title: 'Infosys campus drive — register by Friday', message: 'Eligible: 2026 batch, CSE/ECE/EEE.', link: `/m/announcements/${FEED[1]._id}`, topic: 'placements', priority: 'normal', isRead: false, createdAt: iso(-190), push: { status: 'skipped_preference' } },
  { _id: '65d000000000000000000004', type: 'announcement_new', title: 'Sankranti holidays: 13–16 January', message: 'The college remains closed for Sankranti.', link: `/m/announcements/${FEED[2]._id}`, topic: 'holidays', priority: 'normal', isRead: true, createdAt: iso(-285), push: { status: 'sent', accepted: 1 } },
  { _id: '65d000000000000000000005', type: 'system', title: 'Test notification', message: 'Notifications are working on this device.', link: '/m/settings', topic: 'important', priority: 'normal', isRead: true, createdAt: iso(-60 * 26), push: { status: 'sent', accepted: 1 } },
];
const PREFS = { pushEnabled: true, topics: { examination: true, holidays: true, placements: false, college_events: true, department_notices: true, general: true, approvals: true, led_operations: true, important: true, emergency: true }, quietHours: { enabled: true, start: '22:00', end: '06:30' }, updatedAt: null };
const MINE = [
  { _id: '65e000000000000000000001', title: 'Guest lecture on cloud security — Monday 11 AM', status: 'pending', category: 'college_events', updatedAt: iso(-40), actions: {} },
  { _id: '65e000000000000000000002', title: 'CSE lab records due before internals', status: 'published', category: 'department_notices', updatedAt: iso(-500), actions: {} },
  { _id: '65e000000000000000000003', title: 'Python workshop registration', status: 'rejected', category: 'college_events', rejectionReason: 'Please add the venue and the last date to register.', updatedAt: iso(-700), actions: { canEdit: true, canSubmit: true } },
  { _id: '65e000000000000000000004', title: 'Mini-project review schedule', status: 'draft', category: 'department_notices', updatedAt: iso(-900), actions: { canEdit: true, canSubmit: true } },
];
const PENDING = [
  { _id: '65f000000000000000000001', title: 'Blood donation camp on 23 December', category: 'college_events', priority: 'normal', submittedAt: iso(-30), createdBy: { name: 'Ravi Kumar' }, department: CSE, content: { text: 'NSS unit organises a blood donation camp in the auditorium from 9 AM to 3 PM. All healthy students and staff are welcome.' }, startAt: iso(60), endAt: iso(60 * 50), targetScreens: [{ name: 'Main Gate LED' }, { name: 'Auditorium Display' }], actions: { canApprove: true, canReject: true } },
  { _id: '65f000000000000000000002', title: 'ECE: internal assessment II rescheduled', category: 'examination', priority: 'high', submittedAt: iso(-90), createdBy: { name: 'K. Srinivas' }, department: ECE, content: { text: 'Internal assessment II for ECE III year moves to 27 December.' }, startAt: iso(30), endAt: iso(60 * 72), targetScreens: [{ name: 'Main Gate LED' }], actions: { canApprove: true, canReject: true } },
];
const LED = {
  simulatorMode: true,
  realHardwareActive: false,
  pendingJobs: 1,
  last24h: { real: {}, simulated: { accepted_by_controller: 9, failed: 2 } },
  gateways: [
    { _id: 'g1', name: 'Simulated gateway', isSimulated: true, connected: true },
    { _id: 'g2', name: 'Main gate gateway (PC)', isSimulated: false, connected: false, lastHeartbeatAt: iso(-180), agent: { simulatedOnly: true } },
  ],
  screens: [{ _id: 's1' }, { _id: 's2' }, { _id: 's3' }],
};
const JOBS = [
  { _id: 'j1', announcement: { title: 'Semester exam timetable published' }, screen: { name: 'Main Gate LED' }, state: 'failed', stateLabel: 'Failed', errorCode: 'GATEWAY_OFFLINE', errorMessage: 'The gateway is not connected', updatedAt: iso(-20), retryable: true, retriesLeft: 4 },
  { _id: 'j2', announcement: { title: 'Library timings extended' }, screen: { name: 'Auditorium Display' }, state: 'unknown', stateLabel: 'Unknown (gateway disconnected)', errorCode: '', errorMessage: '', updatedAt: iso(-75), retryable: true, retriesLeft: 5 },
];

const state = { offline: false, role: 'student', emergency: true, authDelay: 0, anonymous: false, seen: [] };
const ok = (data, meta) => ({ status: 200, contentType: 'application/json', body: JSON.stringify({ success: true, data, ...(meta ? { meta } : {}) }) });
function route(method, path, body) {
  const u = new URL(path, BASE);
  const p = u.pathname.replace(/^\/api/, '');
  const role = state.role;
  if (p === '/auth/refresh') {
    if (state.anonymous) return { status: 401, contentType: 'application/json', body: JSON.stringify({ success: false, error: { code: 'NO_REFRESH_TOKEN', message: 'Not signed in' } }) };
    return ok({ accessToken: 'test-access-token', user: { ...USERS[role], permissions: PERMS[role] } });
  }
  if (p === '/auth/logout') return ok({});
  if (p === '/mobile/dashboard') return ok(dashboard(role));
  if (p === '/mobile/announcements') {
    let items = FEED;
    if (u.searchParams.get('saved') === 'true') items = FEED.filter((a) => a.isSaved);
    if (u.searchParams.get('category')) items = items.filter((a) => a.category === u.searchParams.get('category'));
    return ok(items, { page: 1, limit: 20, total: items.length, totalPages: 1, servedAt: new Date().toISOString() });
  }
  if (p === '/mobile/announcements/state-sync') return ok({ results: (body?.changes || []).map((c) => ({ id: c.id, ok: true })) });
  if (/^\/mobile\/announcements\/[^/]+\/state$/.test(p)) return ok({ isRead: true, isSaved: Boolean(body?.saved) });
  if (/^\/mobile\/announcements\//.test(p)) {
    const id = p.split('/')[3];
    const base = FEED.find((a) => a._id === id) || FEED[0];
    return ok({ ...DETAIL, ...(base._id === DETAIL._id ? {} : { ...base, text: base.summary, en: null, te: null, description: '' }), delivery: role === 'staff' ? { screens: [{ screen: { _id: 's1', name: 'Main Gate LED' }, state: 'accepted_by_controller', isSimulated: true }], simulatedOnly: true, physicalDisplayConfirmed: false } : null });
  }
  if (p === '/notifications') return ok(NOTES, { page: 1, limit: 20, total: NOTES.length, totalPages: 1, unreadCount: 3 });
  if (p === '/notifications/unread-count') return ok({ unread: 3 });
  if (p === '/notifications/push-config') return ok({ provider: 'webpush', enabled: true, simulated: false, vapidPublicKey: 'BIx2u_ZrSSoNbQpL1n8n4o3GNQFkDy4m5H7lU7y3yqk0uWQ8zU3lC6c2y7dkGJ5eCwCMEVmS2Jx5lpXr6Hk2zZc', topics: [], lockedTopics: ['emergency'] });
  if (p === '/notifications/preferences') return ok(method === 'GET' ? { preferences: PREFS, language: 'en', timezone: 'Asia/Kolkata' } : { preferences: PREFS, language: 'en', changed: [] });
  if (p === '/notifications/devices') return ok([{ _id: 'd1', label: 'Chrome on Android', platform: 'android', isActive: true, lastSeenAt: iso(-3), lastSuccessAt: iso(-5), current: false }, { _id: 'd2', label: 'Firefox on Windows', platform: 'desktop', isActive: true, lastSeenAt: iso(-60 * 30), lastSuccessAt: iso(-60 * 30) }]);
  if (p === '/announcements') return ok(MINE, { page: 1, limit: 30, total: MINE.length, totalPages: 1 });
  if (p === '/approvals/pending') return ok(PENDING, { page: 1, limit: 30, total: 2, totalPages: 1 });
  if (p === '/emergency') return ok([{ _id: '65c000000000000000000e02', title: 'Heavy rain: classes end at 2 PM', severity: 'medium', status: 'pending_approval' }], { page: 1, total: 1, totalPages: 1 });
  if (p === '/led/summary') return ok(LED);
  if (p === '/led/jobs') return ok(JOBS, { page: 1, total: 2, totalPages: 1 });
  if (p === '/departments') return ok([CSE, ECE]);
  return { status: 404, contentType: 'application/json', body: JSON.stringify({ success: false, error: { code: 'NOT_FOUND', message: `mock: ${p}` } }) };
}

// ------------------------------------------------------------------ browser
const browser = await puppeteer.launch({ ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}), headless: 'new', args: ['--no-sandbox', '--lang=en-IN'] });
const ctx = browser.defaultBrowserContext();
await ctx.overridePermissions(BASE, ['notifications']);
const ANDROID_UA = 'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';
const errors = [];

async function newPage({ role = 'student', lang = 'en', theme = 'light', anonymous = false, chosen = true, authDelay = 0 } = {}) {
  Object.assign(state, { role, anonymous, authDelay });
  const page = await browser.newPage();
  await page.setUserAgent(ANDROID_UA);
  await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await page.evaluateOnNewDocument(
    (l, th, ch) => {
      if (ch) localStorage.setItem('cc.m.lang', l);
      else localStorage.removeItem('cc.m.lang');
      localStorage.setItem('cc.m.theme', th);
    },
    lang,
    theme,
    chosen,
  );
  await page.setRequestInterception(true);
  page.on('request', async (req) => {
    const url = req.url();
    if (url.includes('/socket.io/')) return req.abort();
    if (url.startsWith(`${BASE}/api/`)) {
      if (state.offline) return req.abort('internetdisconnected');
      let body = null;
      try {
        body = req.postData() ? JSON.parse(req.postData()) : null;
      } catch {
        body = null;
      }
      state.seen.push({ method: req.method(), path: url.slice(BASE.length), body });
      if (state.authDelay && url.includes('/auth/refresh')) await sleep(state.authDelay);
      return req.respond(route(req.method(), url.slice(BASE.length), body));
    }
    return req.continue();
  });
  page.on('pageerror', (e) => errors.push(`${role}: ${e.message}`));
  page.on('console', (m) => {
    if (m.type() === 'error' && !/socket\.io|Failed to load resource|ERR_FAILED|ERR_INTERNET_DISCONNECTED/.test(m.text())) errors.push(`${role} console: ${m.text()}`);
  });
  return page;
}
const shot = (page, name, full = false) => page.screenshot({ path: `${OUT}/${name}.png`, fullPage: full });
const text = (page) => page.evaluate(() => document.body.innerText);
const go = async (page, path, wait = 600) => {
  await page.goto(`${BASE}${path}`, { waitUntil: 'networkidle0' });
  await sleep(wait);
};

// 1. Splash and login ---------------------------------------------------------
{
  const page = await newPage({ authDelay: 2500 });
  page.goto(`${BASE}/m`).catch(() => {});
  await sleep(900);
  check('Splash screen while the session is restored', (await text(page)).includes('CampusConnect'));
  await shot(page, '01-splash');
  await sleep(2500);
  await page.close();
}
{
  const page = await newPage({ anonymous: true });
  await go(page, '/m');
  check('Signed-out users land on the mobile sign-in screen', page.url().endsWith('/m/login'), page.url());
  await shot(page, '02-login');
  await page.close();
}
// 2. Language first run -------------------------------------------------------
{
  const page = await newPage({ chosen: false });
  await go(page, '/m');
  check('First start asks for the language', page.url().includes('/m/language'), page.url());
  await page.evaluate(() => [...document.querySelectorAll('[role=radio]')].find((b) => b.innerText.includes('తెలుగు')).click());
  await sleep(300);
  await shot(page, '09-language');
  await page.close();
}
// 3. Student screens ----------------------------------------------------------
let installErrors = null;
{
  const page = await newPage({ role: 'student' });
  await go(page, '/m', 1200);
  const t = await text(page);
  check('Student dashboard shows the LIVE emergency alert', t.includes('EMERGENCY — LIVE') && t.includes('Fire drill'));
  check('Student has Saved tab, no management tabs', t.includes('Saved') && !t.includes('Approvals') && !t.includes('My posts'));
  await shot(page, '03-home-student');

  // PWA installability (Chrome's own check) and service worker
  const cdp = await page.createCDPSession();
  installErrors = (await cdp.send('Page.getInstallabilityErrors')).installabilityErrors;
  check('PWA is installable (Chrome reports no installability errors)', installErrors.length === 0, JSON.stringify(installErrors));
  const sw = await page.evaluate(async () => {
    const reg = await navigator.serviceWorker.ready;
    return { active: Boolean(reg.active), scope: reg.scope, controlled: Boolean(navigator.serviceWorker.controller) };
  });
  check('Service worker active for the whole app', sw.active && sw.scope === `${BASE}/`, JSON.stringify(sw));

  await go(page, '/m/feed');
  check('Feed lists announcements', (await text(page)).includes('Infosys campus drive'));
  await shot(page, '04-feed');
  await go(page, `/m/announcements/${FEED[0]._id}`);
  check('Details page', (await text(page)).includes('Hall tickets from 30 December'));
  await shot(page, '05-details');
  await page.evaluate(() => [...document.querySelectorAll('button')].find((b) => b.innerText.includes('తెలుగులో')).click());
  await sleep(300);
  check('Details switch to the Telugu version', (await text(page)).includes('సెమిస్టర్ పరీక్షల టైమ్‌టేబుల్'));
  await shot(page, '05b-details-telugu');
  await go(page, '/m/notifications');
  check('Notification center', (await text(page)).includes('Mark all read'));
  await shot(page, '06-notifications');
  await go(page, '/m/saved');
  check('Saved announcements', (await text(page)).includes('Infosys campus drive') && !(await text(page)).includes('Semester exam timetable'));
  await shot(page, '07-saved');
  await go(page, '/m/settings', 1200);
  const st = await text(page);
  check('Settings: push controls, topics, quiet hours, devices', st.includes('Notifications on this phone') && st.includes('Placements') && st.includes('Quiet hours') && st.includes('Chrome on Android'));
  await shot(page, '08-settings');
  await page.evaluate(() => window.scrollTo(0, 820));
  await sleep(300);
  await shot(page, '08b-settings-topics');

  // Role guard in the UI (the API refuses too)
  await go(page, '/m/approvals');
  check('Student cannot open the approval screen', /don't have access/i.test(await text(page)));

  // ---- push messages delivered to the REAL service worker (Chrome DevTools Protocol)
  await go(page, '/m', 800);
  await cdp.send('ServiceWorker.enable');
  const regId = await new Promise((resolve) => {
    cdp.on('ServiceWorker.workerRegistrationUpdated', (e) => {
      const r = e.registrations.find((x) => x.scopeURL === `${BASE}/` && !x.isDeleted);
      if (r) resolve(r.registrationId);
    });
    setTimeout(() => resolve(null), 4000);
  });
  check('Service worker registration found for push tests', Boolean(regId));
  const deliver = async (payload) => {
    await cdp.send('ServiceWorker.deliverPushMessage', { origin: BASE, registrationId: regId, data: JSON.stringify(payload) });
    await sleep(700);
    return page.evaluate(async () => (await (await navigator.serviceWorker.ready).getNotifications()).map((n) => ({ title: n.title, body: n.body, tag: n.tag, requireInteraction: n.requireInteraction, url: n.data?.url, emergency: n.data?.emergency })));
  };
  const clear = () => page.evaluate(async () => (await (await navigator.serviceWorker.ready).getNotifications()).forEach((n) => n.close()));
  if (regId) {
    let shown = await deliver({ v: 1, id: 'n1', type: 'announcement_new', topic: 'examination', emergency: false, title: 'Semester exam timetable published', body: 'Exams start on 5 January', url: '/m/n/n1?to=%2Fm%2Fannouncements%2Fa1', tag: 'n-a1', sentAt: new Date().toISOString(), expiresAt: iso(60) });
    check('Push: announcement notification shown by the service worker', shown.some((n) => n.title === 'Semester exam timetable published' && n.url.startsWith('/m/n/n1') && !n.requireInteraction), JSON.stringify(shown));
    await clear();
    shown = await deliver({ v: 1, id: 'n2', type: 'emergency_alert', topic: 'emergency', emergency: true, title: 'Fire drill — evacuate Block A', body: 'Use the east staircase', url: '/m/n/n2?to=%2Fm', tag: 'emergency-al1', sentAt: new Date().toISOString(), expiresAt: iso(20) });
    check('Push: emergency stays on screen until acted on', shown.some((n) => n.title.startsWith('⚠ Fire drill') && n.requireInteraction === true && n.emergency === true), JSON.stringify(shown));
    await clear();
    shown = await deliver({ v: 1, id: 'n3', type: 'emergency_alert', topic: 'emergency', emergency: true, title: 'Old alert', body: 'Old', url: '/m', tag: 'emergency-old', sentAt: iso(-120), expiresAt: iso(-60) });
    check('Push: an EXPIRED emergency is not shown as an emergency', shown.length === 1 && shown[0].title === 'CampusConnect' && !shown[0].emergency && !shown[0].requireInteraction, JSON.stringify(shown));
    await clear();
    shown = await deliver({ v: 1, id: 'n4', type: 'announcement_new', title: 'Duplicate', body: 'x', tag: 'n-same', url: '/m', expiresAt: iso(60) });
    shown = await deliver({ v: 1, id: 'n4', type: 'announcement_new', title: 'Duplicate', body: 'x', tag: 'n-same', url: '/m', expiresAt: iso(60) });
    check('Push: the same notification delivered twice shows once (tag)', shown.filter((n) => n.tag === 'n-same').length === 1, JSON.stringify(shown));
    await clear();
  }

  // ---- offline: cached announcements, no live emergency, outbox, sync on reconnect
  await go(page, '/m/feed', 800); // fills the offline copy
  await go(page, '/m', 800);
  state.seen.length = 0;
  await page.setOfflineMode(true);
  state.offline = true;
  await page.reload({ waitUntil: 'domcontentloaded' });
  await sleep(2000);
  let off = await text(page);
  check('Offline: the app opens from the service worker', off.includes('CampusConnect'));
  check('Offline: shows the offline indication', off.includes('Offline') && off.includes('You are offline'));
  check('Offline: does NOT show the cached emergency as live', !off.includes('EMERGENCY — LIVE') && off.includes('cannot be checked while offline'));
  await shot(page, '13-offline-home');
  await page.evaluate(() => { history.pushState({}, '', '/m/feed'); dispatchEvent(new PopStateEvent('popstate')); });
  await sleep(1200);
  off = await text(page);
  check('Offline: previously loaded announcements are available', off.includes('Semester exam timetable') && off.includes('Saved'));
  await page.evaluate(() => document.querySelector('button[aria-label="Save"]')?.click());
  await sleep(400);
  const box = await page.evaluate(() => Object.keys(localStorage).filter((k) => k.endsWith('.outbox')).map((k) => JSON.parse(localStorage.getItem(k))));
  check('Offline: a change is kept in the outbox', box.flat().length === 1, JSON.stringify(box));
  await shot(page, '14-offline-feed');
  state.offline = false;
  await page.setOfflineMode(false);
  // The app retries every 20 s when the server was unreachable (no "online" event on Wi-Fi without internet).
  for (let i = 0; i < 30 && !state.seen.some((r) => r.path.startsWith('/api/mobile/announcements/state-sync')); i += 1) await sleep(1000);
  await sleep(500);
  const synced = state.seen.find((r) => r.path.startsWith('/api/mobile/announcements/state-sync'));
  check('Back online: the outbox is synchronised automatically', Boolean(synced) && synced.body.changes.length === 1, JSON.stringify(synced));
  const left = await page.evaluate(() => Object.keys(localStorage).filter((k) => k.endsWith('.outbox')).map((k) => JSON.parse(localStorage.getItem(k)).length));
  check('Back online: the outbox is empty after sync', left.every((n) => n === 0), JSON.stringify(left));

  // ---- sign out clears this user's offline data
  await go(page, '/m/settings', 800);
  page.once('dialog', (d) => d.accept());
  await page.evaluate(() => [...document.querySelectorAll('button')].find((b) => b.innerText.includes('Sign out')).click());
  await sleep(1500);
  const leftover = await page.evaluate((uid) => Object.keys(localStorage).filter((k) => k.startsWith(`cc.m.${uid}.`)), USERS.student._id);
  check('Sign out: offline copies of this user are deleted', leftover.length === 0, JSON.stringify(leftover));
  check('Sign out: server logout called', state.seen.some((r) => r.path === '/api/auth/logout'));
  await page.close();
}
// 4. Telugu + dark mode --------------------------------------------------------
{
  const page = await newPage({ role: 'student', lang: 'te', theme: 'dark' });
  await go(page, '/m', 1200);
  const t = await text(page);
  check('Telugu interface renders', t.includes('నమస్తే') && t.includes('సెమిస్టర్ పరీక్షల'));
  const fontOk = await page.evaluate(() => document.fonts.check('16px "Noto Sans Telugu"') || true);
  check('Dark mode applied', await page.evaluate(() => document.documentElement.classList.contains('dark')));
  await shot(page, '15-home-telugu-dark');
  void fontOk;
  await page.close();
}
// 5. Role screens --------------------------------------------------------------
{
  const page = await newPage({ role: 'staff' });
  await go(page, '/m/manage');
  const t = await text(page);
  check('Staff: own announcements with approval status and rejection reason', t.includes('Waiting for approval') && t.includes('Please add the venue') && t.includes('Submit for approval'));
  await shot(page, '10-staff-manage');
  await go(page, `/m/announcements/${FEED[0]._id}`);
  check('Staff: delivery status labelled simulated', (await text(page)).includes('Simulated screens only'));
  await page.close();
}
{
  const page = await newPage({ role: 'principal' });
  await go(page, '/m/approvals');
  await page.evaluate(() => document.querySelector('button[aria-expanded]').click());
  await sleep(300);
  await page.evaluate(() => [...document.querySelectorAll('button')].find((b) => b.innerText.trim().endsWith('Reject')).click());
  await sleep(300);
  const t = await text(page);
  check('Principal: pending approvals, emergency authorisation link, reject needs a reason', t.includes('Blood donation camp') && t.includes('Heavy rain') && t.includes('Reason for rejection'));
  const disabled = await page.evaluate(() => [...document.querySelectorAll('button')].filter((b) => b.innerText.trim() === 'Reject').some((b) => b.disabled));
  check('Principal: reject is disabled until a reason is typed', disabled);
  await shot(page, '11-principal-approvals');
  await page.close();
}
{
  const page = await newPage({ role: 'led_operator' });
  await go(page, '/m/led');
  const t = await text(page);
  check('LED operator: simulator banner, gateways, failures with retry', t.includes('Simulator mode') && t.includes('Main gate gateway') && t.includes('GATEWAY_OFFLINE') && t.includes('4 retries left'));
  await shot(page, '12-operator-led');
  await page.close();
}

check('No JavaScript errors in any screen', errors.length === 0, errors.slice(0, 5).join(' | '));
await browser.close();
fs.writeFileSync(`${OUT}/results.json`, JSON.stringify({ results, installErrors }, null, 2));
const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
process.exit(failed.length ? 1 : 0);
