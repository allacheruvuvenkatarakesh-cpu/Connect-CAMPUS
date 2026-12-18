// Phase 10: the Web Push provider against a LOCAL fake push service.
// The fake service plays the browser's push server: it checks the VAPID signature and DECRYPTS the
// message with the subscription's private key, exactly as a real phone would. No real push service
// (FCM/Mozilla/Apple) is contacted.
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import http from 'node:http';
import { after, before, describe, it } from 'node:test';
import ece from 'http_ece';
import webpush from 'web-push';
import { LogPushProvider, WebPushProvider, createPushProvider } from '../src/services/pushProvider.js';

const vapid = webpush.generateVAPIDKeys();
const received = [];
let mode = 201;
let server;
let base;

function newSubscription(path = `/push/${crypto.randomUUID()}`) {
  const ecdh = crypto.createECDH('prime256v1');
  ecdh.generateKeys();
  const auth = crypto.randomBytes(16);
  return {
    ecdh,
    auth,
    sub: { endpoint: `${base}${path}`, keys: { p256dh: ecdh.getPublicKey().toString('base64url'), auth: auth.toString('base64url') } },
  };
}

function verifyVapid(authorization) {
  const m = /^vapid t=([^,]+), k=(.+)$/.exec(authorization || '');
  if (!m) return { ok: false, why: 'no vapid header' };
  const [h, p, s] = m[1].split('.');
  const raw = Buffer.from(m[2], 'base64url');
  const key = crypto.createPublicKey({ key: { kty: 'EC', crv: 'P-256', x: raw.subarray(1, 33).toString('base64url'), y: raw.subarray(33, 65).toString('base64url') }, format: 'jwk' });
  const ok = crypto.verify('sha256', Buffer.from(`${h}.${p}`), { key, dsaEncoding: 'ieee-p1363' }, Buffer.from(s, 'base64url'));
  const claims = JSON.parse(Buffer.from(p, 'base64url').toString());
  return { ok, claims, publicKey: m[2] };
}

before(async () => {
  server = http.createServer((req, res) => {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => {
      received.push({ path: req.url, headers: req.headers, body: Buffer.concat(chunks) });
      if (mode === 'hang') return; // never answers → client timeout
      res.statusCode = mode;
      res.end();
    });
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => server.close());

const provider = () => new WebPushProvider({ vapidPublicKey: vapid.publicKey, vapidPrivateKey: vapid.privateKey, vapidSubject: 'mailto:it@college.example', timeoutMs: 500 });

describe('WebPushProvider (standard Web Push, VAPID, aes128gcm)', () => {
  it('sends an encrypted, VAPID-signed message that only the subscriber can read', async () => {
    mode = 201;
    received.length = 0;
    const { ecdh, auth, sub } = newSubscription();
    const payload = { v: 1, id: 'n1', title: 'Exam timetable published', body: 'Semester exams from 5 Jan', emergency: false };
    const r = await provider().send(sub, payload, { ttlSeconds: 600, urgency: 'high' });
    assert.equal(r.ok, true);
    assert.equal(r.statusCode, 201);
    assert.equal(r.simulated, false);

    const req = received[0];
    assert.equal(req.headers['content-encoding'], 'aes128gcm');
    assert.equal(req.headers.ttl, '600');
    assert.equal(req.headers.urgency, 'high');
    assert.ok(!req.body.toString('latin1').includes('Exam timetable'), 'the body is encrypted');

    const v = verifyVapid(req.headers.authorization, sub.endpoint);
    assert.equal(v.ok, true, 'VAPID signature verifies with the public key');
    assert.equal(v.publicKey, vapid.publicKey);
    assert.equal(v.claims.aud, base);
    assert.equal(v.claims.sub, 'mailto:it@college.example');
    assert.ok(v.claims.exp * 1000 > Date.now());

    const plain = ece.decrypt(req.body, { version: 'aes128gcm', privateKey: ecdh, authSecret: auth });
    assert.deepEqual(JSON.parse(plain.toString('utf8')), payload);
  });

  it('a different subscription key cannot decrypt it', async () => {
    received.length = 0;
    const { sub } = newSubscription();
    await provider().send(sub, { title: 'x' });
    const other = newSubscription();
    assert.throws(() => ece.decrypt(received[0].body, { version: 'aes128gcm', privateKey: other.ecdh, authSecret: other.auth }));
  });

  it('classifies push-service answers: expired, rate limited, server error, bad VAPID, timeout', async () => {
    const { sub } = newSubscription();
    for (const [status, expect] of [
      [410, { ok: false, gone: true, retryable: false, code: 'SUBSCRIPTION_EXPIRED' }],
      [404, { ok: false, gone: true, retryable: false, code: 'SUBSCRIPTION_EXPIRED' }],
      [429, { ok: false, gone: false, retryable: true, code: 'RATE_LIMITED' }],
      [503, { ok: false, gone: false, retryable: true, code: 'PUSH_SERVICE_ERROR' }],
      [403, { ok: false, gone: false, retryable: false, code: 'VAPID_REJECTED' }],
      [413, { ok: false, gone: false, retryable: false, code: 'PAYLOAD_TOO_LARGE' }],
    ]) {
      mode = status;
      const r = await provider().send(sub, { title: 't' });
      for (const [k, val] of Object.entries(expect)) assert.equal(r[k], val, `${status} ${k}`);
    }
    mode = 'hang';
    const t = await provider().send(sub, { title: 't' });
    assert.equal(t.code, 'TIMEOUT');
    assert.equal(t.retryable, true);
    mode = 201;
  });

  it('an unreachable push service is a temporary network error, never a crash', async () => {
    const { sub } = newSubscription();
    sub.endpoint = 'http://127.0.0.1:1/push/x';
    const r = await provider().send(sub, { title: 't' });
    assert.equal(r.ok, false);
    assert.equal(r.code, 'NETWORK_ERROR');
    assert.equal(r.retryable, true);
  });

  it('malformed subscription keys fail cleanly', async () => {
    const r = await provider().send({ endpoint: `${base}/x`, keys: { p256dh: 'AAAA', auth: 'BBBB' } }, { title: 't' });
    assert.equal(r.ok, false);
    assert.equal(r.code, 'ENCRYPTION_FAILED');
  });
});

describe('development and disabled providers', () => {
  it('log provider records, marks results simulated and still offers a VAPID key for subscribing', async () => {
    const p = new LogPushProvider();
    assert.equal(p.publicKey.length > 80, true);
    const r = await p.send({ endpoint: 'https://fcm.googleapis.com/fcm/send/x' }, { title: 'hello' });
    assert.equal(r.ok, true);
    assert.equal(r.simulated, true);
    assert.equal(p.sent[0].endpointHost, 'fcm.googleapis.com');
  });
  it('disabled provider never sends', async () => {
    const p = createPushProvider({ provider: 'disabled' });
    assert.equal(p.name, 'disabled');
    assert.equal((await p.send()).code, 'PUSH_DISABLED');
  });
});
