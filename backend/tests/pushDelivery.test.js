// Phase 10 — push delivery and device registration, running the REAL pushService code.
// Only MongoDB is replaced by a small in-memory store (the database test binary cannot be
// downloaded in every environment); the push provider is either a scripted fake or the REAL
// WebPushProvider talking to a local fake push service that decrypts the message.
// No real push service (FCM / Mozilla / Apple) and no physical phone is involved.
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import http from 'node:http';
import { after, before, beforeEach, describe, it } from 'node:test';
import ece from 'http_ece';
import webpush from 'web-push';

const models = await import('../src/models/index.js');
const { AuditLog } = await import('../src/models/AuditLog.js');
const push = await import('../src/services/pushService.js');
const { WebPushProvider } = await import('../src/services/pushProvider.js');
const { decryptSecret } = await import('../src/utils/secretBox.js');
const { env } = await import('../src/config/env.js');

// ------------------------------------------------------------------ tiny in-memory "MongoDB"
const get = (doc, path) => path.split('.').reduce((v, k) => (v == null ? v : v[k]), doc);
const eq = (a, b) => String(a) === String(b);
function match(doc, filter = {}) {
  return Object.entries(filter).every(([k, cond]) => {
    if (k === '$and') return cond.every((c) => match(doc, c));
    const v = get(doc, k);
    if (cond && typeof cond === 'object' && !Array.isArray(cond) && !(cond instanceof Date) && Object.keys(cond).some((x) => x.startsWith('$'))) {
      if ('$in' in cond) return cond.$in.some((x) => eq(x, v));
      if ('$ne' in cond) return !eq(v, cond.$ne);
      return true;
    }
    return eq(v, cond);
  });
}
function applySet(doc, set = {}) {
  for (const [k, val] of Object.entries(set)) {
    const parts = k.split('.');
    let o = doc;
    for (const p of parts.slice(0, -1)) o = o[p] ??= {};
    o[parts.at(-1)] = val;
  }
}
const q = (fn) => {
  const c = { select: () => c, lean: () => c, sort: () => c, populate: () => c, limit: () => c, skip: () => c, then: (res, rej) => Promise.resolve().then(fn).then(res, rej) };
  return c;
};
const clone = (x) => structuredClone(x);
const store = { Notification: [], User: [], PushDevice: [], EmergencyAlert: [], Announcement: [], AuditLog: [] };
const originals = [];
function fake(Model, name) {
  const rows = () => store[name];
  const set = (k, fn) => {
    originals.push([Model, k, Model[k]]);
    Model[k] = fn;
  };
  set('find', (f) => q(() => rows().filter((d) => match(d, f)).map(clone)));
  set('findOne', (f) => q(() => clone(rows().find((d) => match(d, f)) ?? null)));
  set('findById', (id) => q(() => clone(rows().find((d) => eq(d._id, id)) ?? null)));
  set('countDocuments', (f) => Promise.resolve(rows().filter((d) => match(d, f)).length));
  set('updateOne', (f, u) => {
    const d = rows().find((x) => match(x, f));
    if (d) applySet(d, u.$set);
    return Promise.resolve({ modifiedCount: d ? 1 : 0 });
  });
  set('updateMany', (f, u) => {
    const ds = rows().filter((x) => match(x, f));
    for (const d of ds) applySet(d, u.$set);
    return Promise.resolve({ modifiedCount: ds.length });
  });
  set('deleteOne', (f) => {
    const i = rows().findIndex((x) => match(x, f));
    if (i >= 0) rows().splice(i, 1);
    return Promise.resolve({ deletedCount: i >= 0 ? 1 : 0 });
  });
  set('findOneAndDelete', (f) =>
    q(() => {
      const i = rows().findIndex((x) => match(x, f));
      return i >= 0 ? rows().splice(i, 1)[0] : null;
    }),
  );
  set('findOneAndUpdate', (f, u, opts = {}) =>
    q(() => {
      let d = rows().find((x) => match(x, f));
      if (!d && opts.upsert) {
        d = { _id: oid(), createdAt: new Date(), ...u.$setOnInsert };
        rows().push(d);
      }
      if (d) applySet(d, u.$set);
      return clone(d ?? null);
    }),
  );
  set('insertMany', (docs) => {
    const out = docs.map((d) => ({ _id: oid(), createdAt: new Date(), ...clone(d) }));
    rows().push(...out);
    return Promise.resolve(out);
  });
  set('create', (doc) => {
    rows().push({ _id: oid(), ...doc });
    return Promise.resolve(doc);
  });
}
const oid = () => crypto.randomBytes(12).toString('hex');
for (const [name, Model] of Object.entries({ ...models, AuditLog })) if (store[name]) fake(Model, name);
after(() => {
  for (const [M, k, fn] of originals) M[k] = fn;
});

// ------------------------------------------------------------------ fixtures
const P256 = () => {
  const e = crypto.createECDH('prime256v1');
  e.generateKeys();
  return e;
};
function subscriptionFor(endpoint) {
  const ecdh = P256();
  const auth = crypto.randomBytes(16);
  return { ecdh, auth, sub: { endpoint, keys: { p256dh: ecdh.getPublicKey().toString('base64url'), auth: auth.toString('base64url') } } };
}
const USER = { id: 'u1', role: 'student', tokenVersion: 0, name: 'Asha' };
const req = (user = USER) => ({ user, ip: '127.0.0.1', get: (h) => (h === 'user-agent' ? 'Mozilla/5.0 (Linux; Android 14) Chrome/131 Mobile' : undefined) });

/** Scripted provider: per endpoint, a list of answers. */
class ScriptedProvider {
  constructor() {
    this.name = 'scripted';
    this.simulated = false;
    this.publicKey = 'test';
    this.calls = [];
    this.script = new Map();
  }
  async send(sub, payload, options) {
    this.calls.push({ endpoint: sub.endpoint, payload, options });
    const list = this.script.get(sub.endpoint) || [];
    return list.length ? list.shift() : { ok: true, statusCode: 201 };
  }
}
const GONE = { ok: false, gone: true, retryable: false, code: 'SUBSCRIPTION_EXPIRED', statusCode: 410 };
const BUSY = { ok: false, gone: false, retryable: true, code: 'PUSH_SERVICE_ERROR', statusCode: 503 };

let provider;
async function addDevice(user, endpoint, extra = {}) {
  const s = subscriptionFor(endpoint);
  const { device } = await push.registerDevice(user, { subscription: s.sub, ...extra }, req(user));
  return { ...s, device };
}
function note(extra = {}) {
  const n = { _id: oid(), recipient: 'u1', type: 'announcement_new', title: 'Exam timetable', message: 'Semester exams from 5 Jan', link: '/m/announcements/a1', topic: 'examination', priority: 'normal', category: 'examination', entityType: 'Announcement', entityId: 'a1', dedupeKey: 'announcement:a1', push: { status: 'pending' }, createdAt: new Date(), ...extra };
  store.Notification.push(n);
  return n;
}
const pushOf = (n) => store.Notification.find((x) => x._id === n._id).push;

beforeEach(() => {
  for (const k of Object.keys(store)) store[k].length = 0;
  store.User.push({ _id: 'u1', role: 'student', isActive: true, tokenVersion: 0, preferredLanguage: 'en', notificationPreferences: {} });
  store.User.push({ _id: 'u2', role: 'staff', isActive: true, tokenVersion: 0, preferredLanguage: 'en', notificationPreferences: {} });
  provider = new ScriptedProvider();
  push.setPushProvider(provider);
});

// ------------------------------------------------------------------ tests
describe('device registration', () => {
  it('stores the subscription encrypted, never returns it, and refreshes the same endpoint', async () => {
    const a = await addDevice(USER, 'https://fcm.googleapis.com/fcm/send/dev-1');
    assert.equal(store.PushDevice.length, 1);
    const raw = store.PushDevice[0];
    assert.ok(raw.subscription.data && raw.subscription.iv && raw.subscription.tag);
    assert.ok(!JSON.stringify(raw).includes('dev-1'), 'endpoint not stored in clear text');
    assert.equal(JSON.parse(decryptSecret(raw.subscription, env.push.encryptionKey)).endpoint, 'https://fcm.googleapis.com/fcm/send/dev-1');
    assert.equal(a.device.label, 'Chrome on Android');
    assert.equal(a.device.platform, 'android');
    assert.equal('subscription' in a.device, false);
    // Token refresh: same endpoint again → same device, no duplicate.
    const again = await push.registerDevice(USER, { subscription: a.sub }, req());
    assert.equal(again.created, false);
    assert.equal(store.PushDevice.length, 1);
    assert.equal(store.AuditLog.filter((x) => x.action === 'notification.device.register').length, 1);
  });

  it('refuses push services that are not allowed and non-https endpoints', async () => {
    for (const endpoint of ['https://evil.example/push/1', 'http://fcm.googleapis.com/fcm/send/1', 'http://192.168.1.10/p']) {
      await assert.rejects(() => push.registerDevice(USER, { subscription: subscriptionFor(endpoint).sub }, req()), (e) => e.statusCode === 400 && e.code === 'INVALID_SUBSCRIPTION', endpoint);
    }
    assert.equal(store.PushDevice.length, 0);
  });

  it('several devices per user; previousEndpoint retires the old subscription; a shared phone moves to the new account', async () => {
    await addDevice(USER, 'https://fcm.googleapis.com/fcm/send/phone');
    await addDevice(USER, 'https://updates.push.services.mozilla.com/wpush/v2/laptop');
    assert.equal((await push.listDevices(USER)).length, 2);
    // pushsubscriptionchange: the browser gave the phone a new endpoint
    await addDevice(USER, 'https://fcm.googleapis.com/fcm/send/phone-NEW', { previousEndpoint: 'https://fcm.googleapis.com/fcm/send/phone' });
    const list = await push.listDevices(USER, { endpoint: 'https://fcm.googleapis.com/fcm/send/phone-NEW' });
    assert.equal(list.length, 2);
    assert.equal(list.filter((d) => d.current).length, 1);
    // Another person signs in on the same phone: the device follows the signed-in account.
    const other = { id: 'u2', role: 'staff', tokenVersion: 0 };
    const moved = await push.registerDevice(other, { subscription: (await addDevice(USER, 'https://fcm.googleapis.com/fcm/send/shared')).sub }, req(other));
    assert.equal(moved.reassigned, true);
    assert.equal(store.PushDevice.find((d) => d._id === moved.device._id).user, 'u2');
  });

  it('at most 10 active devices per user', async () => {
    for (let i = 0; i < 12; i += 1) await addDevice(USER, `https://fcm.googleapis.com/fcm/send/d${i}`);
    assert.equal(store.PushDevice.filter((d) => d.isActive).length, 10);
    assert.equal(store.PushDevice.filter((d) => d.disabledReason === 'too_many_devices').length, 2);
  });

  it('unregister removes the device (own devices only) and is audited', async () => {
    await addDevice(USER, 'https://fcm.googleapis.com/fcm/send/mine');
    await assert.rejects(() => push.unregisterDevice({ id: 'u2' }, { endpoint: 'https://fcm.googleapis.com/fcm/send/mine' }, req()), (e) => e.statusCode === 404);
    await push.unregisterDevice(USER, { endpoint: 'https://fcm.googleapis.com/fcm/send/mine' }, req());
    assert.equal(store.PushDevice.length, 0);
    assert.ok(store.AuditLog.some((x) => x.action === 'notification.device.unregister'));
  });

  it('no registration when the server has no push provider', async () => {
    push.setPushProvider({ name: 'disabled', publicKey: '' });
    await assert.rejects(() => push.registerDevice(USER, { subscription: subscriptionFor('https://fcm.googleapis.com/x').sub }, req()), (e) => e.statusCode === 503 && e.code === 'PUSH_NOT_CONFIGURED');
  });
});

describe('delivery', () => {
  it('sends to every active device; records accepted counts; second run sends nothing (no duplicates)', async () => {
    await addDevice(USER, 'https://fcm.googleapis.com/fcm/send/a');
    await addDevice(USER, 'https://fcm.googleapis.com/fcm/send/b');
    const n = note();
    const r = await push.deliverPushes([n._id]);
    assert.equal(r.sent, 1);
    assert.equal(provider.calls.length, 2);
    assert.deepEqual({ ...pushOf(n), at: undefined }, { status: 'sent', devices: 2, accepted: 2, failed: 0, at: undefined });
    await push.deliverPushes([n._id]);
    assert.equal(provider.calls.length, 2, 'already sent: not sent again');
  });

  it('expired subscription (410) is removed; the notification is partial', async () => {
    await addDevice(USER, 'https://fcm.googleapis.com/fcm/send/live');
    await addDevice(USER, 'https://fcm.googleapis.com/fcm/send/dead');
    provider.script.set('https://fcm.googleapis.com/fcm/send/dead', [GONE]);
    const n = note();
    await push.deliverPushes([n._id]);
    assert.equal(pushOf(n).status, 'partial');
    assert.equal(store.PushDevice.length, 1, 'invalid token deleted');
  });

  it('temporary failure on every device: stays pending and the job retries; the retry delivers once', async () => {
    await addDevice(USER, 'https://fcm.googleapis.com/fcm/send/flaky');
    provider.script.set('https://fcm.googleapis.com/fcm/send/flaky', [BUSY]);
    const n = note();
    await assert.rejects(() => push.deliverPushes([n._id]), /retry/);
    assert.equal(pushOf(n).status, 'pending');
    await push.deliverPushes([n._id]);
    assert.equal(pushOf(n).status, 'sent');
    assert.equal(provider.calls.filter((c) => c.payload.id === n._id).length, 2, 'one failed try + one delivery');
  });

  it('a device that keeps failing is switched off', async () => {
    await addDevice(USER, 'https://fcm.googleapis.com/fcm/send/broken');
    store.PushDevice[0].consecutiveFailures = env.push.maxConsecutiveFailures - 1;
    provider.script.set('https://fcm.googleapis.com/fcm/send/broken', [BUSY]);
    await assert.rejects(() => push.deliverPushes([note()._id]));
    assert.equal(store.PushDevice[0].isActive, false);
    assert.equal(store.PushDevice[0].disabledReason, 'too_many_failures');
  });

  it('preferences: topic off, push off, quiet hours, no devices', async () => {
    await addDevice(USER, 'https://fcm.googleapis.com/fcm/send/p');
    const u = store.User[0];
    u.notificationPreferences = { topics: { examination: false } };
    const a = note();
    await push.deliverPushes([a._id]);
    assert.equal(pushOf(a).status, 'skipped_preference');
    u.notificationPreferences = { pushEnabled: false };
    const b = note({ dedupeKey: 'b' });
    await push.deliverPushes([b._id]);
    assert.equal(pushOf(b).status, 'disabled');
    u.notificationPreferences = { quietHours: { enabled: true, start: '00:00', end: '23:59' } };
    const c = note({ dedupeKey: 'c' });
    await push.deliverPushes([c._id]);
    assert.equal(pushOf(c).status, 'skipped_quiet_hours');
    assert.equal(provider.calls.length, 0);
    const d = note({ recipient: 'u2', dedupeKey: 'd' });
    await push.deliverPushes([d._id]);
    assert.equal(pushOf(d).status, 'no_devices');
  });

  it('emergency alerts ignore push-off and quiet hours, are urgent and expire with the alert', async () => {
    await addDevice(USER, 'https://fcm.googleapis.com/fcm/send/e');
    store.User[0].notificationPreferences = { pushEnabled: false, quietHours: { enabled: true, start: '00:00', end: '23:59' } };
    const now = new Date();
    store.EmergencyAlert.push({ _id: 'al1', status: 'active', endAt: new Date(now.getTime() + 20 * 60e3) });
    const e = note({ type: 'emergency_alert', topic: 'emergency', priority: 'emergency', entityType: 'EmergencyAlert', entityId: 'al1', title: 'Fire drill', message: 'Leave Block A now', link: '/m', dedupeKey: 'emergency:al1' });
    await push.deliverPushes([e._id], now);
    assert.equal(pushOf(e).status, 'sent');
    const call = provider.calls[0];
    assert.equal(call.options.urgency, 'high');
    assert.ok(call.options.ttlSeconds <= 20 * 60, 'TTL never outlives the alert');
    assert.equal(call.payload.emergency, true);
    assert.ok(new Date(call.payload.expiresAt) <= new Date(now.getTime() + 20 * 60e3));
  });

  it('an emergency that already ended is never pushed late', async () => {
    await addDevice(USER, 'https://fcm.googleapis.com/fcm/send/e2');
    store.EmergencyAlert.push({ _id: 'al2', status: 'expired', endAt: new Date(Date.now() - 1000) });
    const e = note({ type: 'emergency_alert', topic: 'emergency', priority: 'emergency', entityType: 'EmergencyAlert', entityId: 'al2', dedupeKey: 'emergency:al2' });
    await push.deliverPushes([e._id]);
    assert.equal(pushOf(e).status, 'expired');
    assert.equal(provider.calls.length, 0);
  });

  it('revoked sessions (password change / sign out everywhere) stop pushes to old devices', async () => {
    await addDevice(USER, 'https://fcm.googleapis.com/fcm/send/old');
    store.User[0].tokenVersion = 1;
    const n = note();
    await push.deliverPushes([n._id]);
    assert.equal(pushOf(n).status, 'no_devices');
    assert.equal(provider.calls.length, 0);
  });

  it('Telugu devices get the Telugu version of a published announcement', async () => {
    await addDevice(USER, 'https://fcm.googleapis.com/fcm/send/te', { language: 'te' });
    store.Announcement.push({ _id: 'a1', languageVersions: { te: { title: 'సెమిస్టర్ పరీక్షలు', text: 'జనవరి 5 నుండి' } } });
    await push.deliverPushes([note()._id]);
    assert.equal(provider.calls[0].payload.title, 'సెమిస్టర్ పరీక్షలు');
  });
});

describe('end to end with the real Web Push provider and a local fake push service', () => {
  let server;
  let base;
  const got = [];
  before(async () => {
    server = http.createServer((rq, rs) => {
      const chunks = [];
      rq.on('data', (c) => chunks.push(c));
      rq.on('end', () => {
        got.push({ path: rq.url, headers: rq.headers, body: Buffer.concat(chunks) });
        rs.statusCode = 201;
        rs.end();
      });
    });
    await new Promise((r) => server.listen(0, '127.0.0.1', r));
    base = `http://127.0.0.1:${server.address().port}`;
  });
  after(() => server.close());

  it('the phone receives only a generic, non-confidential approval message', async () => {
    const keys = webpush.generateVAPIDKeys();
    push.setPushProvider(new WebPushProvider({ vapidPublicKey: keys.publicKey, vapidPrivateKey: keys.privateKey, vapidSubject: 'mailto:it@college.example' }));
    const s = subscriptionFor(`${base}/push/phone-1`); // http://localhost is accepted in tests only
    await push.registerDevice(USER, { subscription: s.sub }, req());
    const n = note({ type: 'announcement_rejected', topic: 'approvals', title: 'Announcement rejected', message: '"Staff salary revision": figures are wrong', link: '/announcements/x1', dedupeKey: null });
    await push.deliverPushes([n._id]);
    assert.equal(pushOf(n).status, 'sent');
    const msg = JSON.parse(ece.decrypt(got[0].body, { version: 'aes128gcm', privateKey: s.ecdh, authSecret: s.auth }).toString());
    assert.equal(msg.title, 'Your announcement needs changes');
    assert.ok(!JSON.stringify(msg).includes('salary'), 'no draft title or reason in the push');
    assert.ok(msg.url.startsWith(`/m/n/${n._id}`));
  });
});
