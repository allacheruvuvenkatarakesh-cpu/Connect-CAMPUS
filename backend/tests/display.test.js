// Phase 5: screens, media, display engine, publishing, gateways — real HTTP + Socket.IO + in-memory MongoDB.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import { io as connect } from 'socket.io-client';
import request from 'supertest';

// Uploads go to a temp folder for this test run (read by env.js at import time).
process.env.UPLOAD_DIR = await fs.mkdtemp(path.join(os.tmpdir(), 'scl-uploads-'));

const { createApp } = await import('../src/app.js');
const { Announcement, AuditLog, Campus, Department, DisplayContent, Gateway, PublishingLog, Screen } = await import('../src/models/index.js');
const { runDisplaySchedule } = await import('../src/services/ledService.js');
const { signAccessToken } = await import('../src/services/tokenService.js');
const { closeSocket } = await import('../src/socket/index.js');
const { initRealtime } = await import('../src/socket/realtime.js');
const { bearer, createUser, startDb, stopDb } = await import('./helpers/testUtils.js');

let server;
let url;
const u = {};
const s = {};
const sockets = [];
let simGateway;

// ---------------------------------------------------------------- helpers
const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(64, 7)]);
const MP4 = Buffer.concat([Buffer.from([0, 0, 0, 0x20]), Buffer.from('ftypisom'), Buffer.alloc(64, 1)]);
const EXE = Buffer.concat([Buffer.from('MZ'), Buffer.alloc(64, 0)]);

function track(sock) {
  sockets.push(sock);
  return sock;
}

/** A simulated display page that renders and acknowledges everything it receives. */
function openDisplay(screen, { key, ack = { accepted: true, rendered: true } } = {}) {
  const sock = track(connect(`${url}/display`, { auth: { screen, key }, transports: ['websocket'], reconnection: false, forceNew: true }));
  sock.screen = screen;
  sock.received = [];
  sock.on('display:content', (item, cb) => {
    sock.received.push(item);
    if (ack) cb(ack);
  });
  return sock;
}

function userSocket(user) {
  return track(connect(url, { auth: { token: signAccessToken(user) }, transports: ['websocket'], reconnection: false, forceNew: true }));
}

function once(sock, event, predicate = () => true, ms = 4000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      sock.off(event, handler);
      reject(new Error(`Timed out waiting for "${event}"`));
    }, ms);
    function handler(payload) {
      if (!predicate(payload)) return;
      clearTimeout(timer);
      sock.off(event, handler);
      resolve(payload);
    }
    sock.on(event, handler);
  });
}

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

/** Close every display page opened for a screen (so earlier pages cannot answer for it). */
async function closeDisplays(screen) {
  for (const sock of sockets) if (sock.screen === screen && sock.connected) sock.disconnect();
  await wait(150);
}

let seq = 0;
async function approved(over = {}) {
  seq += 1;
  return Announcement.create({
    title: `Display test ${seq}`,
    content: { text: `Message ${seq}` },
    category: 'general',
    createdBy: u.staff._id,
    status: 'approved',
    approvedBy: u.principal._id,
    approvedAt: new Date(),
    targetScreens: [s.simA._id, s.simB._id, s.keyed._id, s.maint._id],
    startAt: new Date(Date.now() - 3600e3),
    endAt: new Date(Date.now() + 48 * 3600e3),
    ...over,
  });
}

const publish = (user, announcementId, screenIds) =>
  request(server).post('/api/display/publish').set(bearer(user)).send({ announcementId: String(announcementId), screenIds: screenIds.map(String) });

async function waitForLogState(logId, state, ms = 3000) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    const log = await PublishingLog.findById(logId).lean();
    if (log?.state === state) return log;
    await wait(50);
  }
  return PublishingLog.findById(logId).lean();
}

// ---------------------------------------------------------------- setup
before(async () => {
  await startDb();
  server = http.createServer(createApp());
  initRealtime(server);
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  url = `http://127.0.0.1:${server.address().port}`;

  const campus = await Campus.create({ name: 'Test College', code: 'TC', displayName: 'Test College of Engineering' });
  const cse = await Department.create({ name: 'CSE', code: 'CSE', campus: campus._id });
  simGateway = await Gateway.create({ name: 'Simulated gateway', campus: campus._id, isSimulated: true, type: 'simulated' });
  const sim = (code, slug, extra = {}) =>
    Screen.create({ name: `${code} LED`, code, slug, campus: campus._id, departments: [cse._id], gateway: simGateway._id, dimensions: { widthPx: 384, heightPx: 96 }, ...extra });
  s.simA = await sim('SIM-A', 'sim-a', { screenType: 'outdoor_led' });
  s.simB = await sim('SIM-B', 'sim-b', { screenType: 'scrolling_board' });
  s.keyed = await sim('SIM-KEY', 'sim-key');
  s.maint = await sim('SIM-MAINT', 'sim-maint', { displayStatus: 'maintenance' });

  u.admin = await createUser({ role: 'super_admin', email: 'admin@d.local' });
  u.principal = await createUser({ role: 'principal', email: 'principal@d.local' });
  u.staff = await createUser({ role: 'staff', email: 'staff@d.local', department: cse._id, campus: campus._id });
  u.operator = await createUser({ role: 'led_operator', email: 'operator@d.local' });
  u.viewer = await createUser({ role: 'viewer', email: 'viewer@d.local' });
});

after(async () => {
  for (const sock of sockets) sock.disconnect();
  await closeSocket();
  await stopDb();
  await fs.rm(process.env.UPLOAD_DIR, { recursive: true, force: true });
});

// ================================================================= screen management
describe('screen registration (Super Admin only)', () => {
  const body = (over = {}) => ({
    name: 'Library Notice Board',
    code: 'LIB-01',
    building: 'Library',
    location: 'Entrance',
    screenType: 'digital_notice',
    orientation: 'portrait',
    dimensions: { widthPx: 1080, heightPx: 1920, pixelPitchMm: 2.5 },
    controller: { brand: 'simulated', model: 'Browser simulator', protocol: 'simulated' },
    ...over,
  });

  it('Super Admin registers a screen; slug and simulated gateway are filled in', async () => {
    const res = await request(server).post('/api/screens').set(bearer(u.admin)).send(body()).expect(201);
    assert.equal(res.body.data.slug, 'lib-01');
    assert.equal(res.body.data.displayUrl, '/display/lib-01');
    assert.equal(res.body.data.integrationMode, 'simulated');
    assert.equal(res.body.data.dimensions.pixelPitchMm, 2.5);
    assert.equal(res.body.data.gateway.isSimulated, true);
    assert.equal(res.body.data.isDemo, false);
    assert.ok(await AuditLog.exists({ action: 'screen.register', entityId: res.body.data._id }));
  });

  it('staff, operator, principal and viewer cannot register screens', async () => {
    for (const who of ['staff', 'operator', 'principal', 'viewer']) {
      await request(server).post('/api/screens').set(bearer(u[who])).send(body({ code: `X-${who}`.toUpperCase().slice(0, 20) })).expect(403);
    }
  });

  it('validates input: duplicates, sizes, slugs, unknown fields', async () => {
    await request(server).post('/api/screens').set(bearer(u.admin)).send(body()).expect(409);
    await request(server).post('/api/screens').set(bearer(u.admin)).send(body({ code: 'BAD-1', dimensions: { widthPx: 2, heightPx: 96 } })).expect(400);
    await request(server).post('/api/screens').set(bearer(u.admin)).send(body({ code: 'BAD-2', slug: 'Not A Slug' })).expect(400);
    await request(server).post('/api/screens').set(bearer(u.admin)).send(body({ code: 'BAD-3', isDemo: true })).expect(400);
  });

  it('a hardware screen needs a physical gateway and a real controller brand', async () => {
    const r = await request(server).post('/api/screens').set(bearer(u.admin)).send(body({ code: 'HW-X', integrationMode: 'hardware', controller: { brand: 'novastar', protocol: 'unknown', connectionType: 'lan' } })).expect(400);
    assert.equal(r.body.error.code, 'VALIDATION_ERROR');
    await request(server).post('/api/screens').set(bearer(u.admin)).send(body({ code: 'HW-Y', integrationMode: 'hardware', gateway: String(simGateway._id), controller: { brand: 'novastar', connectionType: 'lan' } })).expect(400);
  });

  it('admin can set maintenance; operators cannot edit screens', async () => {
    const created = await Screen.findOne({ code: 'LIB-01' });
    const r = await request(server).put(`/api/screens/${created._id}`).set(bearer(u.admin)).send({ displayStatus: 'maintenance', dimensions: { widthPx: 1080, heightPx: 1920 } }).expect(200);
    assert.equal(r.body.data.displayStatus, 'maintenance');
    assert.equal(r.body.data.dimensions.pixelPitchMm, 2.5); // merged
    await request(server).put(`/api/screens/${created._id}`).set(bearer(u.operator)).send({ displayStatus: 'active' }).expect(403);
  });

  it('reference data for the registration form is available to signed-in users', async () => {
    const d = await request(server).get('/api/departments').set(bearer(u.operator)).expect(200);
    assert.ok(d.body.data.some((x) => x.code === 'CSE'));
    await request(server).get('/api/campuses').set(bearer(u.viewer)).expect(200);
    await request(server).get('/api/departments').expect(401);
  });

  it('lists screens with filters for type and status', async () => {
    const r = await request(server).get('/api/screens?screenType=outdoor_led').set(bearer(u.operator)).expect(200);
    assert.deepEqual(r.body.data.map((x) => x.code), ['SIM-A']);
    await request(server).get('/api/screens?screenType=hologram').set(bearer(u.operator)).expect(400);
  });
});

// ================================================================= media
describe('media upload and validation', () => {
  const upload = (user, buf, type, name = 'file.bin', purpose = '') =>
    request(server).post(`/api/media${purpose ? `?purpose=${purpose}` : ''}`).set(bearer(user)).set('Content-Type', type).set('X-File-Name', encodeURIComponent(name)).send(buf);

  it('staff uploads an image and a video; files are identified by content', async () => {
    const img = await upload(u.staff, PNG, 'image/png', 'poster.png').expect(201);
    assert.equal(img.body.data.kind, 'image');
    assert.equal(img.body.data.mimeType, 'image/png');
    assert.match(img.body.data.url, /\/api\/media\/[a-f0-9]{24}\/file\?exp=\d+&sig=/);
    const vid = await upload(u.staff, MP4, 'application/octet-stream', 'clip.mp4').expect(201);
    assert.equal(vid.body.data.kind, 'video');
    assert.equal(vid.body.data.mimeType, 'video/mp4');
  });

  it('rejects executables (even renamed), mismatched types, empty bodies', async () => {
    const r = await upload(u.staff, EXE, 'image/png', 'innocent.png').expect(415);
    assert.equal(r.body.error.code, 'UNSUPPORTED_MEDIA');
    await upload(u.staff, Buffer.from('<svg onload="alert(1)"></svg>'), 'image/svg+xml', 'x.svg').expect(415);
    await upload(u.staff, PNG, 'image/jpeg', 'lie.jpg').expect(400);
    await request(server).post('/api/media').set(bearer(u.staff)).set('Content-Type', 'image/png').expect(400);
  });

  it('viewer and operator cannot upload; only admins can upload the logo', async () => {
    await upload(u.viewer, PNG, 'image/png').expect(403);
    await upload(u.operator, PNG, 'image/png').expect(403);
    await upload(u.staff, PNG, 'image/png', 'logo.png', 'logo').expect(403);
    await upload(u.admin, PNG, 'image/png', 'logo.png', 'logo').expect(201);
  });

  it('files are served only through valid signed URLs', async () => {
    const img = await upload(u.staff, PNG, 'image/png').expect(201);
    const file = await request(server).get(img.body.data.url).expect(200);
    assert.equal(file.headers['content-type'], 'image/png');
    assert.equal(file.headers['x-content-type-options'], 'nosniff');
    const id = img.body.data._id;
    await request(server).get(`/api/media/${id}/file`).expect(404);
    await request(server).get(img.body.data.url.replace(/sig=[^&]+/, 'sig=forged')).expect(404);
    await request(server).get(img.body.data.url.replace(/exp=\d+/, 'exp=1')).expect(404);
  });

  it('image announcements need your own uploaded image', async () => {
    const vid = await upload(u.staff, MP4, 'video/mp4').expect(201);
    const bad = await request(server).post('/api/announcements').set(bearer(u.staff)).send({ title: 'Poster day', category: 'college_events', contentType: 'image', content: { media: vid.body.data._id } }).expect(400);
    assert.ok(bad.body.error.details.some((d) => d.field === 'content.media'));
    const img = await upload(u.staff, PNG, 'image/png').expect(201);
    const okRes = await request(server).post('/api/announcements').set(bearer(u.staff)).send({ title: 'Poster day', category: 'college_events', contentType: 'image', content: { media: img.body.data._id, text: 'Caption' } }).expect(201);
    assert.match(okRes.body.data.content.mediaUrl, /sig=/);
  });
});

// ================================================================= publishing to simulated screens
describe('publishing to multiple simulated LED screens', () => {
  it('display confirmed (simulated) when a display page is open; content arrives live', async () => {
    const page = openDisplay('sim-a');
    await once(page, 'display:sync');
    const ann = await approved({ contentType: 'scrolling_text', content: { text: 'Exams begin Monday' } });

    const res = await publish(u.operator, ann._id, [s.simA._id]).expect(200);
    const d = res.body.data.deliveries[0];
    assert.equal(d.state, 'display_confirmed');
    assert.equal(d.isSimulated, true);
    assert.equal(d.stateLabel, 'Display confirmed (simulated)');
    assert.deepEqual(d.history.map((h) => h.state), ['queued', 'gateway_received', 'accepted_by_controller', 'display_confirmed']);
    assert.match(d.history.at(-1).detail, /not a physical LED/);
    assert.equal(page.received.at(-1).text, 'Exams begin Monday');
    assert.equal(page.received.at(-1).contentType, 'scrolling_text');
    assert.equal(res.body.data.announcement.status, 'published');
    assert.ok(await DisplayContent.exists({ announcement: ann._id, screen: s.simA._id, status: 'active' }));
    assert.ok(await AuditLog.exists({ action: 'announcement.publish', entityId: ann._id }));
  });

  it('publishes to several screens at once with an independent state per screen', async () => {
    const pageA = openDisplay('sim-a');
    await once(pageA, 'display:sync');
    const ann = await approved();
    const res = await publish(u.operator, ann._id, [s.simA._id, s.simB._id]).expect(200);
    const byScreen = Object.fromEntries(res.body.data.deliveries.map((x) => [x.screen.code, x.state]));
    assert.equal(byScreen['SIM-A'], 'display_confirmed');
    assert.equal(byScreen['SIM-B'], 'unknown'); // no page open for sim-b
  });

  it('with no display page open the state is UNKNOWN, and the content appears when a page connects', async () => {
    const ann = await approved({ content: { text: 'Shown when the page opens' } });
    const res = await publish(u.operator, ann._id, [s.simB._id]).expect(200);
    assert.equal(res.body.data.deliveries[0].state, 'unknown');
    assert.match(res.body.data.deliveries[0].history.at(-1).detail, /No simulated display page is open/);
    const page = openDisplay('sim-b');
    const sync = await once(page, 'display:sync');
    assert.ok(sync.playlist.some((p) => p.text === 'Shown when the page opens'));
  });

  it('static text and scrolling text keep their own display settings', async () => {
    const page = openDisplay('sim-a');
    await once(page, 'display:sync');
    const ann = await approved({ contentType: 'static_text', content: { text: 'Library closed today' }, displaySettings: { animation: 'none', textAlign: 'left', fontFamily: 'serif' } });
    await publish(u.operator, ann._id, [s.simA._id]).expect(200);
    const item = page.received.at(-1);
    assert.equal(item.contentType, 'static_text');
    assert.equal(item.displaySettings.animation, 'none');
    assert.equal(item.displaySettings.fontFamily, 'serif');
  });

  it('image and video content reach the display with working signed media URLs', async () => {
    const img = await request(server).post('/api/media').set(bearer(u.staff)).set('Content-Type', 'image/png').send(PNG).expect(201);
    const vid = await request(server).post('/api/media').set(bearer(u.staff)).set('Content-Type', 'video/mp4').send(MP4).expect(201);
    const page = openDisplay('sim-a');
    await once(page, 'display:sync');

    const a1 = await approved({ contentType: 'image', content: { text: 'Fest poster', media: img.body.data._id } });
    const a2 = await approved({ contentType: 'video', content: { text: '', media: vid.body.data._id } });
    assert.equal((await publish(u.operator, a1._id, [s.simA._id]).expect(200)).body.data.deliveries[0].state, 'display_confirmed');
    assert.equal((await publish(u.operator, a2._id, [s.simA._id]).expect(200)).body.data.deliveries[0].state, 'display_confirmed');

    const [imgItem, vidItem] = page.received.slice(-2);
    assert.equal(imgItem.media.kind, 'image');
    assert.equal(vidItem.media.kind, 'video');
    const f1 = await request(server).get(imgItem.media.url).expect(200);
    assert.equal(f1.headers['content-type'], 'image/png');
    const f2 = await request(server).get(vidItem.media.url).expect(200);
    assert.equal(f2.headers['content-type'], 'video/mp4');
    // Media on an active display is also public without a signature (display pages)
    await request(server).get(`/api/media/${img.body.data._id}/file`).expect(200);
  });

  it('a display page that cannot render reports failure', async () => {
    await closeDisplays('sim-b');
    const page = openDisplay('sim-b', { ack: { accepted: false, reason: 'Video codec not supported by this browser' } });
    await once(page, 'display:sync');
    const ann = await approved();
    const d = (await publish(u.operator, ann._id, [s.simB._id]).expect(200)).body.data.deliveries[0];
    assert.equal(d.state, 'failed');
    assert.equal(d.errorCode, 'RECEIVER_REJECTED');
    page.disconnect();
  });

  it('emergency content overrides normal content on the display', async () => {
    const ann = await approved({ category: 'emergency', isEmergency: true, priority: 'emergency', content: { text: 'Evacuate Block C now' } });
    await publish(u.operator, ann._id, [s.simA._id]).expect(200);
    const feed = await request(server).get('/api/display/screens/sim-a').expect(200);
    assert.equal(feed.body.data.emergencyOverride, true);
    const playing = feed.body.data.playlist.filter((p) => feed.body.data.nowPlayingIds.includes(p.id));
    assert.ok(playing.length >= 1 && playing.every((p) => p.isEmergency));
    // stop it again so later tests see normal content
    const dc = await DisplayContent.findOne({ announcement: ann._id, status: 'active' });
    await request(server).delete(`/api/display/content/${dc._id}`).set(bearer(u.operator)).expect(200);
  });
});

// ================================================================= authorization & content rules
describe('unauthorized publishing and content rules', () => {
  it('only LED operators and Super Admin can publish', async () => {
    const ann = await approved();
    await request(server).post('/api/display/publish').send({ announcementId: String(ann._id), screenIds: [String(s.simA._id)] }).expect(401);
    for (const who of ['staff', 'principal', 'viewer']) {
      await publish(u[who], ann._id, [s.simA._id]).expect(403);
    }
    await publish(u.admin, ann._id, [s.simA._id]).expect(200);
  });

  it('rejected, pending, draft and expired content cannot be displayed', async () => {
    const rejected = await Announcement.create({ title: 'Rejected one', content: { text: 'x' }, createdBy: u.staff._id, status: 'rejected', rejectionReason: 'No', targetScreens: [s.simA._id] });
    const r1 = await publish(u.operator, rejected._id, [s.simA._id]).expect(409);
    assert.equal(r1.body.error.code, 'REJECTED_NOT_PUBLISHABLE');
    const pending = await Announcement.create({ title: 'Pending one', content: { text: 'x' }, createdBy: u.staff._id, status: 'pending', targetScreens: [s.simA._id] });
    assert.equal((await publish(u.operator, pending._id, [s.simA._id]).expect(409)).body.error.code, 'NOT_APPROVED');
    const expired = await approved({ startAt: new Date(Date.now() - 3 * 3600e3), endAt: new Date(Date.now() - 1000) });
    assert.ok(['EXPIRED', 'NOT_APPROVED'].includes((await publish(u.operator, expired._id, [s.simA._id]).expect(409)).body.error.code));
    assert.ok(await AuditLog.exists({ action: 'announcement.publish', outcome: 'denied' }));
  });

  it('only screens the Principal approved can be selected', async () => {
    const ann = await approved({ targetScreens: [s.simA._id] });
    const r = await publish(u.operator, ann._id, [s.simA._id, s.simB._id]).expect(409);
    assert.equal(r.body.error.code, 'SCREEN_NOT_APPROVED');
  });

  it('screens under maintenance cannot receive content', async () => {
    const ann = await approved();
    const r = await publish(u.operator, ann._id, [s.maint._id]).expect(409);
    assert.equal(r.body.error.code, 'SCREEN_UNAVAILABLE');
  });

  it('the public display feed only contains published content', async () => {
    const draft = await Announcement.create({ title: 'Secret draft', content: { text: 'not for screens' }, createdBy: u.staff._id, targetScreens: [s.simA._id] });
    const feed = await request(server).get('/api/display/screens/sim-a').expect(200);
    assert.ok(!feed.body.data.playlist.some((p) => p.announcementId === String(draft._id)));
    assert.equal(feed.body.data.mode, 'simulation');
    await request(server).get('/api/display/screens/no-such-screen').expect(404);
  });
});

// ================================================================= connections
describe('screen disconnection and reconnection', () => {
  it('opening and closing a display page drives online/offline status and live events', async () => {
    await closeDisplays('sim-b'); // make sure nothing is connected to sim-b
    const monitor = userSocket(u.operator);
    await once(monitor, 'session:ready');

    const online = once(monitor, 'screen:online', (e) => e.screenId === String(s.simB._id));
    const page = openDisplay('sim-b');
    await once(page, 'display:sync');
    await online;
    let st = await request(server).get(`/api/screens/${s.simB._id}/status`).set(bearer(u.operator)).expect(200);
    assert.equal(st.body.data.connectionStatus, 'online');
    assert.equal(st.body.data.liveReceivers, 1);

    const offline = once(monitor, 'screen:offline', (e) => e.screenId === String(s.simB._id));
    page.disconnect();
    await offline;
    await wait(100);
    st = await request(server).get(`/api/screens/${s.simB._id}/status`).set(bearer(u.operator)).expect(200);
    assert.equal(st.body.data.connectionStatus, 'offline');

    // Reconnection: comes back online and receives the current playlist again
    const again = openDisplay('sim-b');
    const sync = await once(again, 'display:sync');
    assert.ok(Array.isArray(sync.playlist));
    st = await request(server).get(`/api/screens/${s.simB._id}/status`).set(bearer(u.operator)).expect(200);
    assert.equal(st.body.data.connectionStatus, 'online');
  });

  it('a display key protects a screen\'s page and feed', async () => {
    const res = await request(server).post(`/api/screens/${s.keyed._id}/display-key`).set(bearer(u.admin)).expect(200);
    const key = res.body.data.key;
    await request(server).post(`/api/screens/${s.keyed._id}/display-key`).set(bearer(u.operator)).expect(403);
    const refused = track(connect(`${url}/display`, { auth: { screen: 'sim-key' }, transports: ['websocket'], reconnection: false, forceNew: true }));
    const err = await once(refused, 'connect_error');
    assert.equal(err.data?.code, 'DISPLAY_NOT_FOUND');
    const okPage = openDisplay('sim-key', { key });
    await once(okPage, 'display:sync');
    await request(server).get('/api/display/screens/sim-key').expect(404);
    await request(server).get(`/api/display/screens/sim-key?key=${encodeURIComponent(key)}`).expect(200);
  });
});

// ================================================================= gateways (hardware path, no real hardware)
describe('gateway delivery path', () => {
  let gw;
  let apiKey;
  let hw;

  function openGateway(handlers = {}) {
    const sock = track(connect(`${url}/gateway`, { auth: { gatewayId: String(gw._id), apiKey }, transports: ['websocket'], reconnection: false, forceNew: true }));
    sock.on('gateway:publish', (job, ack) => (handlers.publish ? handlers.publish(job, ack, sock) : ack({ received: true })));
    return sock;
  }

  before(async () => {
    const res = await request(server).post('/api/gateways').set(bearer(u.admin)).send({ name: 'Block A Pi', location: 'Server room' }).expect(201);
    apiKey = res.body.data.apiKey;
    gw = res.body.data.gateway;
    assert.match(apiKey, /^gk_/);
    hw = await Screen.create({
      name: 'Main Gate Physical', code: 'HW-GATE', slug: 'hw-gate', campus: (await Campus.findOne())._id, integrationMode: 'hardware', gateway: gw._id,
      dimensions: { widthPx: 384, heightPx: 96 }, controller: { brand: 'other', model: 'Unknown controller', protocol: 'unknown', connectionType: 'lan' },
    });
    s.hw = hw;
  });

  const hwAnn = () => approved({ targetScreens: [hw._id] });

  it('the API key is shown once and stored only as a hash; wrong keys are refused', async () => {
    const stored = await Gateway.findById(gw._id).select('+apiKeyHash');
    assert.notEqual(stored.apiKeyHash, apiKey);
    assert.equal(stored.apiKeyHash.length, 64);
    const list = await request(server).get('/api/gateways').set(bearer(u.operator)).expect(200);
    assert.ok(!JSON.stringify(list.body).includes(apiKey));
    const bad = track(connect(`${url}/gateway`, { auth: { gatewayId: String(gw._id), apiKey: 'gk_wrong' }, transports: ['websocket'], reconnection: false, forceNew: true }));
    assert.equal((await once(bad, 'connect_error')).data?.code, 'GATEWAY_AUTH_FAILED');
    await request(server).post(`/api/gateways/${gw._id}/heartbeat`).set('X-Gateway-Key', 'gk_wrong').send({}).expect(401);
    await request(server).post(`/api/gateways/${gw._id}/heartbeat`).set('X-Gateway-Key', apiKey).send({ screens: [{ screenId: String(hw._id), reachable: true }] }).expect(200);
    assert.ok((await Screen.findById(hw._id)).lastHeartbeatAt);
  });

  it('gateway disconnected → delivery FAILED (GATEWAY_OFFLINE)', async () => {
    const ann = await hwAnn();
    const d = (await publish(u.operator, ann._id, [hw._id]).expect(200)).body.data.deliveries[0];
    assert.equal(d.state, 'failed');
    assert.equal(d.errorCode, 'GATEWAY_OFFLINE');
    assert.equal(d.isSimulated, false);
  });

  it('gateway received → controller accepted → display confirmed, only as the gateway reports them', async () => {
    const sock = openGateway({
      publish: (job, ack, g) => {
        ack({ received: true });
        setTimeout(() => g.emit('gateway:delivery', { logId: job.logId, state: 'accepted_by_controller', detail: 'controller ACK' }), 150);
        setTimeout(() => g.emit('gateway:delivery', { logId: job.logId, state: 'display_confirmed', detail: 'controller reported shown' }), 300);
      },
    });
    await once(sock, 'connect');
    const ann = await hwAnn();
    const d = (await publish(u.operator, ann._id, [hw._id]).expect(200)).body.data.deliveries[0];
    assert.equal(d.state, 'gateway_received');
    assert.equal(d.stateLabel, 'Gateway received'); // not labelled simulated, not claimed displayed
    const final = await waitForLogState(d._id, 'display_confirmed');
    assert.deepEqual(final.stateHistory.map((h) => h.state), ['queued', 'gateway_received', 'accepted_by_controller', 'display_confirmed']);
    sock.disconnect();
    await wait(150);
  });

  it('a gateway without an adapter for the controller → FAILED (NO_ADAPTER); retry creates a new attempt', async () => {
    const sock = openGateway({ publish: (_job, ack) => ack({ received: false, code: 'NO_ADAPTER', message: 'No adapter for brand "other"' }) });
    await once(sock, 'connect');
    const ann = await hwAnn();
    const d = (await publish(u.operator, ann._id, [hw._id]).expect(200)).body.data.deliveries[0];
    assert.equal(d.state, 'failed');
    assert.equal(d.errorCode, 'NO_ADAPTER');
    const retry = await request(server).post(`/api/display/deliveries/${d._id}/retry`).set(bearer(u.operator)).expect(200);
    assert.equal(retry.body.data.retryCount, 1);
    assert.equal(retry.body.data.state, 'failed');
    await request(server).post(`/api/display/deliveries/${d._id}/retry`).set(bearer(u.staff)).expect(403);
    sock.disconnect();
    await wait(150);
  });

  it('gateway disconnects before confirming → state becomes UNKNOWN (never assumed shown)', async () => {
    const sock = openGateway({ publish: (_job, ack) => ack({ received: true }) });
    await once(sock, 'connect');
    const ann = await hwAnn();
    const d = (await publish(u.operator, ann._id, [hw._id]).expect(200)).body.data.deliveries[0];
    assert.equal(d.state, 'gateway_received');
    sock.disconnect();
    const after = await waitForLogState(d._id, 'unknown');
    assert.equal(after.state, 'unknown');
    assert.match(after.stateHistory.at(-1).detail, /disconnected before confirming/);
    const st = await request(server).get(`/api/screens/${hw._id}/status`).set(bearer(u.operator)).expect(200);
    assert.equal(st.body.data.connectionStatus, 'offline');
  });

  it('a gateway cannot report on deliveries that were not sent through it, nor move states backwards', async () => {
    const sock = openGateway();
    await once(sock, 'connect');
    const simLog = await PublishingLog.findOne({ isSimulated: true });
    const res = await new Promise((r) => sock.emit('gateway:delivery', { logId: String(simLog._id), state: 'display_confirmed' }, r));
    assert.equal(res.ok, false);
    const confirmed = await PublishingLog.findOne({ gateway: gw._id, state: 'display_confirmed' });
    const back = await new Promise((r) => sock.emit('gateway:delivery', { logId: String(confirmed._id), state: 'gateway_received' }, r));
    assert.equal(back.state, 'display_confirmed');
    sock.disconnect();
  });
});

// ================================================================= scheduling, history, monitoring
describe('scheduling, history and monitoring', () => {
  it('content scheduled for later starts automatically', async () => {
    const page = openDisplay('sim-a');
    await once(page, 'display:sync');
    const ann = await approved({ startAt: new Date(Date.now() + 3600e3), endAt: new Date(Date.now() + 7200e3), content: { text: 'Starts later' } });
    const res = await publish(u.operator, ann._id, [s.simA._id]).expect(200);
    assert.equal(res.body.data.announcement.status, 'scheduled');
    let feed = (await request(server).get('/api/display/screens/sim-a').expect(200)).body.data;
    const item = feed.playlist.find((p) => p.announcementId === String(ann._id));
    assert.ok(item && !feed.nowPlayingIds.includes(item.id));

    // Time passes: move the window to now and run the scheduler tick.
    await Announcement.updateOne({ _id: ann._id }, { $set: { startAt: new Date(Date.now() - 1000) } });
    await DisplayContent.updateOne({ announcement: ann._id, status: 'active' }, { $set: { startAt: new Date(Date.now() - 1000) } });
    const synced = once(page, 'display:sync', (f) => f.nowPlayingIds.length > 0);
    const r = await runDisplaySchedule();
    assert.ok(r.activated >= 1);
    assert.equal((await Announcement.findById(ann._id)).status, 'published');
    feed = await synced;
    assert.ok(feed.playlist.some((p) => p.announcementId === String(ann._id) && feed.nowPlayingIds.includes(p.id)));
  });

  it('ended content expires and leaves the display', async () => {
    const ann = await approved({ content: { text: 'Ends now' } });
    await publish(u.operator, ann._id, [s.simA._id]).expect(200);
    await DisplayContent.updateOne({ announcement: ann._id, status: 'active' }, { $set: { endAt: new Date(Date.now() - 1000) } });
    const r = await runDisplaySchedule();
    assert.ok(r.expiredContent >= 1);
    const feed = (await request(server).get('/api/display/screens/sim-a').expect(200)).body.data;
    assert.ok(!feed.playlist.some((p) => p.announcementId === String(ann._id)));
  });

  it('display history lists deliveries with filters; staff cannot see it', async () => {
    const all = await request(server).get('/api/display/deliveries?limit=50').set(bearer(u.operator)).expect(200);
    assert.ok(all.body.meta.total >= 5);
    const failed = await request(server).get('/api/display/deliveries?state=failed').set(bearer(u.principal)).expect(200);
    assert.ok(failed.body.data.every((d) => d.state === 'failed'));
    const sim = await request(server).get('/api/display/deliveries?simulated=true&limit=50').set(bearer(u.operator)).expect(200);
    assert.ok(sim.body.data.every((d) => d.isSimulated && /\(simulated\)/.test(d.stateLabel)));
    const perScreen = await request(server).get(`/api/screens/${s.simA._id}/history`).set(bearer(u.operator)).expect(200);
    assert.ok(perScreen.body.data.every((d) => d.screen.code === 'SIM-A'));
    await request(server).get('/api/display/deliveries').set(bearer(u.staff)).expect(403);
  });

  it('monitoring summary shows screens, gateways and recent problems', async () => {
    const res = await request(server).get('/api/screens/monitoring/summary').set(bearer(u.operator)).expect(200);
    const d = res.body.data;
    assert.ok(d.counts.total >= 5);
    assert.ok(d.gateways.some((g) => g.isSimulated && g.status === 'online'));
    assert.ok(d.gateways.some((g) => !g.isSimulated));
    assert.ok(d.recentProblems.length >= 1);
    assert.ok(d.screens.find((x) => x.code === 'SIM-A').currentContent);
    await request(server).get('/api/screens/monitoring/summary').set(bearer(u.staff)).expect(403);
  });

  it('branding: admins set the college name; display pages see it', async () => {
    await request(server).put('/api/display/branding').set(bearer(u.operator)).send({ collegeName: 'Hack' }).expect(403);
    await request(server).put('/api/display/branding').set(bearer(u.admin)).send({ collegeName: 'Govt. Engineering College' }).expect(200);
    const feed = (await request(server).get('/api/display/screens/sim-a').expect(200)).body.data;
    assert.equal(feed.branding.collegeName, 'Govt. Engineering College');
  });
});
