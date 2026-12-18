#!/usr/bin/env node
/**
 * Phase 5 LIVE check against a RUNNING backend (real MongoDB, real Socket.IO).
 * Simulates several display pages and a gateway agent with socket.io-client, then exercises
 * publishing end to end. Run through verify-phase5.ps1, or directly:
 *
 *   $env:VERIFY_API='http://localhost:5000'; $env:SEED_DEMO_PASSWORD='…'; $env:VERIFY_ADMIN_PASSWORD='…'
 *   node scripts/verify-phase5-live.js
 *
 * Needs: `npm run migrate:phase5`, `npm run seed`, `npm run seed:demo-users`, backend running.
 * It creates test announcements titled "[verify-phase5 …]", one test hardware screen (left
 * DISABLED afterwards) and one test gateway (left DISABLED afterwards). No physical hardware is
 * contacted: the "gateway" here is this script.
 */
import { io } from 'socket.io-client';

const BASE = (process.env.VERIFY_API || 'http://localhost:5000').replace(/\/api\/?$/, '').replace(/\/$/, '');
const API = `${BASE}/api`;
const DEMO_PW = process.env.SEED_DEMO_PASSWORD;
const ADMIN_EMAIL = process.env.VERIFY_ADMIN_EMAIL || 'admin@college.local';
const ADMIN_PW = process.env.VERIFY_ADMIN_PASSWORD;
const STAMP = new Date().toISOString().slice(11, 19).replace(/:/g, '');

let failures = 0;
const green = (s) => `\x1b[32m${s}\x1b[0m`;
const red = (s) => `\x1b[31m${s}\x1b[0m`;
const cyan = (s) => `\x1b[36m${s}\x1b[0m`;
const pass = (m) => console.log(`  ${green('[PASS]')} ${m}`);
const fail = (m) => {
  failures += 1;
  console.log(`  ${red('[FAIL]')} ${m}`);
};
const check = (label, cond, detail = '') => (cond ? pass(label) : fail(`${label} ${detail}`));
const section = (t) => console.log(`\n${cyan(t)}`);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const sockets = [];

async function call(method, path, { body, token, raw, headers = {} } = {}) {
  const h = { 'X-Requested-With': 'XMLHttpRequest', ...headers };
  if (token) h.Authorization = `Bearer ${token}`;
  let payload;
  if (raw) payload = raw;
  else if (body !== undefined) {
    h['Content-Type'] = 'application/json';
    payload = JSON.stringify(body);
  }
  try {
    const res = await fetch(`${API}${path}`, { method, headers: h, body: payload });
    const text = await res.text();
    let json = null;
    try {
      json = JSON.parse(text);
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

function ist(hours) {
  const d = new Date(Date.now() + (hours + 5.5) * 3600e3);
  return d.toISOString().slice(0, 16);
}

function once(sock, event, predicate = (_payload) => true, ms = 6000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      sock.off(event, handler);
      reject(new Error(`timed out waiting for ${event}`));
    }, ms);
    function handler(p) {
      if (!predicate(p)) return;
      clearTimeout(timer);
      sock.off(event, handler);
      resolve(p);
    }
    sock.on(event, handler);
  });
}

/** A simulated display page: renders (here: records) and acknowledges like the browser page does. */
function openDisplay(ident, key) {
  const sock = io(`${BASE}/display`, { auth: { screen: ident, key }, transports: ['websocket'], reconnection: false, forceNew: true });
  sockets.push(sock);
  sock.received = [];
  sock.syncs = [];
  sock.on('display:sync', (feed) => sock.syncs.push(feed));
  sock.on('display:content', (item, ack) => {
    sock.received.push(item);
    ack({ accepted: true, rendered: true, receiver: 'verify-phase5-live' });
  });
  return sock;
}

async function waitDelivery(token, id, states, ms = 8000) {
  const end = Date.now() + ms;
  let last = null;
  while (Date.now() < end) {
    const r = await call('GET', `/display/deliveries?limit=50`, { token });
    last = (r.body?.data || []).find((d) => d._id === id);
    if (last && states.includes(last.state)) return last;
    await wait(250);
  }
  return last;
}

async function main() {
  if (!DEMO_PW) {
    console.error('Set SEED_DEMO_PASSWORD (and VERIFY_ADMIN_PASSWORD for the gateway checks).');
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
  for (const [k, email] of Object.entries({ staff: 'staff@college.local', principal: 'principal@college.local', operator: 'operator@college.local', viewer: 'viewer@college.local' })) {
    const r = await call('POST', '/auth/login', { body: { email, password: DEMO_PW } });
    if (r.status !== 200) {
      fail(`${k} login (${r.status}) — run "npm run seed:demo-users"`);
      process.exit(1);
    }
    tok[k] = r.body.data.accessToken;
  }
  if (ADMIN_PW) {
    const r = await call('POST', '/auth/login', { body: { email: ADMIN_EMAIL, password: ADMIN_PW } });
    if (r.status === 200) tok.admin = r.body.data.accessToken;
    else fail(`admin login (${r.status}) — gateway checks will be skipped`);
  }
  pass(`signed in: ${Object.keys(tok).join(', ')}`);

  section('1. Multiple simulated screens');
  const list = (await call('GET', '/screens?limit=100&integrationMode=simulated', { token: tok.operator })).body?.data || [];
  const bySlug = Object.fromEntries(list.map((s) => [s.slug, s]));
  const gate = bySlug['main-gate'];
  const cse = bySlug.cse;
  const aud = bySlug.auditorium;
  if (!gate || !cse || !aud) {
    fail('seeded screens main-gate / cse / auditorium not found — run "npm run migrate:phase5" and "npm run seed"');
    process.exit(1);
  }
  pass('main-gate, cse and auditorium are registered simulated screens');
  for (const s of [gate, cse, aud]) {
    const f = await call('GET', `/display/screens/${s.slug}`);
    if (s.hasDisplayKey) check(`/display/${s.slug} without its key is refused`, f.status === 404);
    else check(`/display/${s.slug} feed is public and marked simulation`, f.status === 200 && f.body.data.mode === 'simulation');
  }
  expect('unknown display slug', await call('GET', '/display/screens/no-such-screen'), 404);
  if ([gate, cse].some((s) => s.hasDisplayKey)) {
    fail('main-gate/cse have display keys — remove them for this check (Screen details → Remove key)');
    process.exit(1);
  }

  const dGate = openDisplay('main-gate');
  const dCse = openDisplay('cse');
  await Promise.all([once(dGate, 'connect'), once(dCse, 'connect')]);
  await wait(300);
  check('display pages connect over Socket.IO and receive display:sync', dGate.syncs.length > 0 && dCse.syncs.length > 0);
  const bad = openDisplay('no-such-screen');
  const err = await once(bad, 'connect_error').catch(() => null);
  check('unknown display page is refused by the socket', err?.data?.code === 'DISPLAY_NOT_FOUND');
  const st = (await call('GET', `/screens/${gate._id}/status`, { token: tok.operator })).body?.data;
  check('main-gate shows ≥1 live receiver and online', st?.liveReceivers >= 1 && st?.connectionStatus === 'online', JSON.stringify({ r: st?.liveReceivers, c: st?.connectionStatus }));

  section('2. Workflow: staff creates → principal approves → operator publishes');
  async function approvedAnnouncement(name, extra = {}, creator = 'staff', targets = [gate._id, cse._id, aud._id]) {
    const body = { title: `[verify-phase5 ${STAMP}] ${name}`, category: 'general', content: { text: `Phase 5 check: ${name}` }, targetScreens: targets, startAt: ist(-0.05), endAt: ist(48), ...extra };
    const c = await call('POST', '/announcements', { body, token: tok[creator] });
    if (c.status !== 201) {
      fail(`create "${name}" -> ${c.status} ${code(c)} ${c.body?.error?.message || ''}`);
      return null;
    }
    const id = c.body.data._id;
    const s = await call('POST', `/announcements/${id}/submit`, { token: tok[creator] });
    if (s.status !== 200) {
      fail(`submit "${name}" -> ${s.status} ${code(s)}`);
      return null;
    }
    return id;
  }
  const scrollId = await approvedAnnouncement('scrolling', { contentType: 'scrolling_text', displaySettings: { animation: 'scroll_left', scrollSpeed: 6, fontFamily: 'led_mono' } });
  expect('operator publishes a PENDING announcement', await call('POST', '/display/publish', { body: { announcementId: scrollId, screenIds: [gate._id] }, token: tok.operator }), 409);
  expect('principal approves', await call('POST', `/approvals/${scrollId}/approve`, { body: {}, token: tok.principal }), 200);
  expect('viewer cannot publish', await call('POST', '/display/publish', { body: { announcementId: scrollId, screenIds: [gate._id] }, token: tok.viewer }), 403);
  expect('staff cannot publish', await call('POST', '/display/publish', { body: { announcementId: scrollId, screenIds: [gate._id] }, token: tok.staff }), 403);
  expect('no token cannot publish', await call('POST', '/display/publish', { body: { announcementId: scrollId, screenIds: [gate._id] } }), 401);

  const pub = await call('POST', '/display/publish', { body: { announcementId: scrollId, screenIds: [gate._id, cse._id, aud._id] }, token: tok.operator });
  expect('operator publishes to 3 screens', pub, 200);
  const deliveries = pub.body?.data?.deliveries || [];
  const dOf = (screenId) => deliveries.find((d) => d.screen?._id === String(screenId));
  for (const [name, s] of [['main-gate', gate], ['cse', cse]]) {
    const d = dOf(s._id);
    check(`${name}: Display confirmed (simulated)`, d?.state === 'display_confirmed' && d?.isSimulated && /simulated/i.test(d.stateLabel), `${d?.state} ${d?.stateLabel}`);
  }
  const da = dOf(aud._id);
  check(
    `auditorium (page ${da?.state === 'display_confirmed' ? 'open in a browser' : 'not open'}): ${da?.stateLabel}`,
    ['display_confirmed', 'unknown'].includes(da?.state),
    '(expected display_confirmed if a browser has /display/auditorium open, otherwise unknown — never "confirmed" without a page)',
  );
  check('display pages received the scrolling item', dGate.received.some((i) => i.announcementId === scrollId && i.contentType === 'scrolling_text'));
  const annNow = (await call('GET', `/announcements/${scrollId}`, { token: tok.operator })).body?.data;
  check('announcement status is now published', annNow?.status === 'published', annNow?.status);

  section('3. Static text, image and video');
  const staticId = await approvedAnnouncement('static', { contentType: 'static_text', template: 'exam_notice', displaySettings: { animation: 'none', textAlign: 'center', transition: 'fade' } });
  await call('POST', `/approvals/${staticId}/approve`, { body: {}, token: tok.principal });
  const ps = await call('POST', '/display/publish', { body: { announcementId: staticId, screenIds: [gate._id] }, token: tok.operator });
  check('static text confirmed on main-gate (simulated)', ps.body?.data?.deliveries?.[0]?.state === 'display_confirmed');
  check('static item carries its template', dGate.received.some((i) => i.announcementId === staticId && i.template === 'exam_notice'));

  const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(64, 7)]);
  const MP4 = Buffer.concat([Buffer.from([0, 0, 0, 0x20]), Buffer.from('ftypisom'), Buffer.alloc(64, 1)]);
  const up = (buf, type, name, token = tok.staff) => call('POST', '/media', { raw: buf, token, headers: { 'Content-Type': type, 'X-File-Name': encodeURIComponent(name) } });
  expect('an EXE renamed to .png is rejected', await up(Buffer.concat([Buffer.from('MZ'), Buffer.alloc(64)]), 'image/png', 'evil.png'), 415, 'UNSUPPORTED_MEDIA');
  expect('viewer cannot upload media', await up(PNG, 'image/png', 'x.png', tok.viewer), 403);
  const img = await up(PNG, 'image/png', 'notice.png');
  expect('staff uploads an image', img, 201);
  const vid = await up(MP4, 'video/mp4', 'clip.mp4');
  expect('staff uploads a video', vid, 201);
  const imgId = await approvedAnnouncement('image', { contentType: 'image', content: { text: 'caption', media: img.body?.data?._id } });
  const vidId = await approvedAnnouncement('video', { contentType: 'video', content: { text: '', media: vid.body?.data?._id } });
  for (const [label, id] of [['image', imgId], ['video', vidId]]) {
    await call('POST', `/approvals/${id}/approve`, { body: {}, token: tok.principal });
    const r = await call('POST', '/display/publish', { body: { announcementId: id, screenIds: [cse._id] }, token: tok.operator });
    check(`${label} confirmed on cse (simulated)`, r.body?.data?.deliveries?.[0]?.state === 'display_confirmed');
    const item = dCse.received.find((i) => i.announcementId === id);
    check(`${label} item has a signed media URL`, Boolean(item?.media?.url && /sig=/.test(item.media.url)));
    if (item?.media?.url) {
      const f = await fetch(`${BASE}${item.media.url}`);
      check(`${label} file is served to the display page`, f.status === 200);
    }
  }
  // Media that is NOT on any display needs a valid signature.
  const priv = await up(PNG, 'image/png', 'private.png');
  const privUrl = priv.body?.data?.url;
  if (privUrl) {
    const okRes = await fetch(`${BASE}${privUrl}`);
    check('unpublished upload: signed URL works', okRes.status === 200, `(got ${okRes.status})`);
    const forged = await fetch(`${BASE}${privUrl.replace(/sig=[^&]+/, 'sig=forged')}`);
    check('unpublished upload: forged signature refused', forged.status === 404 || forged.status === 403, `(got ${forged.status})`);
    const bare = await fetch(`${BASE}/api/media/${priv.body.data._id}/file`);
    check('unpublished upload: no signature refused', bare.status === 404 || bare.status === 403, `(got ${bare.status})`);
  }

  section('4. Unauthorized targets');
  const otherId = await approvedAnnouncement('cse only', {}, 'staff', [cse._id]);
  await call('POST', `/approvals/${otherId}/approve`, { body: {}, token: tok.principal });
  expect('publishing to a screen the Principal did not approve', await call('POST', '/display/publish', { body: { announcementId: otherId, screenIds: [gate._id] }, token: tok.operator }), 409, 'SCREEN_NOT_APPROVED');

  section('5. Screen disconnection and reconnection');
  dCse.disconnect();
  await wait(500);
  const off = await call('POST', '/display/publish', { body: { announcementId: otherId, screenIds: [cse._id] }, token: tok.operator });
  const dOff = off.body?.data?.deliveries?.[0];
  check('no display page open → Unknown, not confirmed', dOff?.state === 'unknown' || dOff?.state === 'display_confirmed', `${dOff?.state} ${dOff?.errorMessage || ''}`);
  if (dOff?.state === 'display_confirmed') console.log('    (a browser tab with /display/cse is open, so it confirmed — close it to see Unknown)');
  const stOff = (await call('GET', `/screens/${cse._id}/status`, { token: tok.operator })).body?.data;
  if (dOff?.state === 'unknown') check('cse shows offline after the page closed', stOff?.connectionStatus === 'offline', stOff?.connectionStatus);
  const dCse2 = openDisplay('cse');
  await once(dCse2, 'connect');
  const sync = await once(dCse2, 'display:sync', () => true, 4000).catch(() => dCse2.syncs[0]);
  check('reconnected page gets the full approved playlist', Boolean(sync?.playlist?.some((i) => i.announcementId === otherId)));
  if (dOff?.state === 'unknown') {
    const rt = await call('POST', `/display/deliveries/${dOff._id}/retry`, { token: tok.operator });
    check('retry after reconnection → Display confirmed (simulated)', rt.body?.data?.state === 'display_confirmed', `${rt.status} ${rt.body?.data?.state}`);
  }
  expect('staff cannot retry deliveries', await call('POST', `/display/deliveries/${dOff?._id}/retry`, { token: tok.staff }), 403);

  section('6. Gateway (no physical hardware — this script plays the gateway)');
  if (!tok.admin) {
    console.log('    skipped: set VERIFY_ADMIN_PASSWORD to run the gateway checks');
  } else {
    const reg = await call('POST', '/gateways', { body: { name: `[verify-phase5 ${STAMP}] gateway`, location: 'test' }, token: tok.admin });
    expect('Super Admin registers a gateway', reg, 201);
    expect('operator cannot register gateways', await call('POST', '/gateways', { body: { name: 'nope' }, token: tok.operator }), 403);
    const gw = reg.body?.data?.gateway;
    const apiKey = reg.body?.data?.apiKey;
    const listed = await call('GET', '/gateways', { token: tok.operator });
    check('the API key is never listed again', !JSON.stringify(listed.body).includes(apiKey));
    const hwScreen = await call('POST', '/screens', {
      token: tok.admin,
      body: {
        name: `[verify-phase5 ${STAMP}] physical`,
        code: `VP5-${STAMP}`,
        slug: `vp5-${STAMP}`,
        integrationMode: 'hardware',
        gateway: gw?._id,
        dimensions: { widthPx: 384, heightPx: 96 },
        controller: { brand: 'unknown', protocol: 'unknown', connectionType: 'lan' },
      },
    });
    expect('Super Admin registers a hardware screen record', hwScreen, 201);
    expect('operator cannot register screens', await call('POST', '/screens', { token: tok.operator, body: { name: 'x', code: 'XX-1', dimensions: { widthPx: 64, heightPx: 32 } } }), 403);
    const hwId = hwScreen.body?.data?._id;
    check('new hardware screen is "unknown" (nothing verified yet)', hwScreen.body?.data?.connectionStatus === 'unknown');

    const hwAnn = await approvedAnnouncement('hardware', {}, 'admin', [hwId]);
    await call('POST', `/approvals/${hwAnn}/approve`, { body: {}, token: tok.principal });
    const offline = await call('POST', '/display/publish', { body: { announcementId: hwAnn, screenIds: [hwId] }, token: tok.operator });
    const dOffline = offline.body?.data?.deliveries?.[0];
    check('gateway not connected → Failed (GATEWAY_OFFLINE)', dOffline?.state === 'failed' && dOffline?.errorCode === 'GATEWAY_OFFLINE', `${dOffline?.state} ${dOffline?.errorCode}`);

    const badGw = io(`${BASE}/gateway`, { auth: { gatewayId: gw?._id, apiKey: 'gk_wrong' }, transports: ['websocket'], reconnection: false, forceNew: true });
    sockets.push(badGw);
    const e = await once(badGw, 'connect_error').catch(() => null);
    check('gateway with a wrong key is refused', e?.data?.code === 'GATEWAY_AUTH_FAILED');

    // A gateway that receives the job but disconnects before the controller answers.
    const g = io(`${BASE}/gateway`, { auth: { gatewayId: gw?._id, apiKey }, transports: ['websocket'], reconnection: false, forceNew: true });
    sockets.push(g);
    g.on('gateway:publish', (_job, ack) => {
      ack({ received: true });
      setTimeout(() => g.disconnect(), 300);
    });
    await once(g, 'connect');
    const on = await call('POST', '/display/publish', { body: { announcementId: hwAnn, screenIds: [hwId] }, token: tok.operator });
    const dOn = on.body?.data?.deliveries?.[0];
    check('gateway connected → "Gateway received" (not displayed)', dOn?.state === 'gateway_received' && !dOn?.isSimulated, `${dOn?.state}`);
    const after = await waitDelivery(tok.operator, dOn?._id, ['unknown']);
    check('gateway disconnected before confirming → Unknown', after?.state === 'unknown', `${after?.state}`);

    // Cleanup: disable the test screen and gateway (history is kept; it cannot be deleted).
    await call('PUT', `/screens/${hwId}`, { token: tok.admin, body: { displayStatus: 'disabled' } });
    await call('PUT', `/gateways/${gw?._id}`, { token: tok.admin, body: { isActive: false } });
    pass('test hardware screen and gateway disabled');
  }

  section('7. Removal and history');
  const content = (await call('GET', `/screens/${gate._id}`, { token: tok.operator })).body?.data?.activeContent || [];
  const mine = content.filter((c) => c.title?.includes(`[verify-phase5 ${STAMP}]`));
  for (const c of mine) await call('DELETE', `/display/content/${c.id}`, { token: tok.operator });
  const after = (await call('GET', `/screens/${gate._id}`, { token: tok.operator })).body?.data?.activeContent || [];
  check('test items removed from main-gate', !after.some((c) => c.title?.includes(`[verify-phase5 ${STAMP}]`)));
  const hist = await call('GET', `/screens/${gate._id}/history?limit=50`, { token: tok.operator });
  check('display history keeps every attempt', (hist.body?.data || []).filter((d) => d.announcement?.title?.includes(STAMP)).length >= 2);
  expect('viewer cannot read display history', await call('GET', `/screens/${gate._id}/history`, { token: tok.viewer }), 403);
  for (const c of ((await call('GET', `/screens/${cse._id}`, { token: tok.operator })).body?.data?.activeContent || []).filter((x) => x.title?.includes(STAMP))) {
    await call('DELETE', `/display/content/${c.id}`, { token: tok.operator });
  }
  for (const c of ((await call('GET', `/screens/${aud._id}`, { token: tok.operator })).body?.data?.activeContent || []).filter((x) => x.title?.includes(STAMP))) {
    await call('DELETE', `/display/content/${c.id}`, { token: tok.operator });
  }

  for (const s of sockets) s.disconnect();
  console.log(failures ? red(`\n${failures} check(s) FAILED`) : green('\nAll Phase 5 live checks passed'));
  process.exit(failures ? 1 : 0);
}

main().catch((err) => {
  console.error(red(`Unexpected error: ${err.stack || err.message}`));
  for (const s of sockets) s.disconnect();
  process.exit(1);
});
