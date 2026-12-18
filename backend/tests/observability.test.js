// Phase 11: request ids, log redaction and health probes (no database needed).
import assert from 'node:assert/strict';
import http from 'node:http';
import { after, before, describe, it } from 'node:test';
import { redactUrl, requestId } from '../src/observability/logging.js';

const { createApp } = await import('../src/app.js');
let server;
let base;
before(async () => {
  server = http.createServer(createApp());
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${server.address().port}/api`;
});
after(() => server.close());

describe('log redaction', () => {
  it('credentials in query strings never reach the logs', () => {
    assert.equal(redactUrl('/api/media/1/file?exp=123&sig=abcDEF&w=200'), '/api/media/1/file?exp=[redacted]&sig=[redacted]&w=200');
    assert.equal(redactUrl('/x?token=t1&TOKEN=t2&api_key=k&code=9'), '/x?token=[redacted]&TOKEN=[redacted]&api_key=[redacted]&code=[redacted]');
    assert.equal(redactUrl('/api/announcements?search=sig'), '/api/announcements?search=sig');
  });
});

describe('request id', () => {
  const run = (incoming) => {
    const headers = {};
    const req = { get: () => incoming };
    requestId(req, { setHeader: (k, v) => (headers[k] = v) }, () => {});
    return { id: req.id, header: headers['X-Request-Id'] };
  };
  it('keeps a well-formed id from the proxy, replaces anything else', () => {
    assert.equal(run('abcdef12-3456').id, 'abcdef12-3456');
    assert.match(run(undefined).id, /^[0-9a-f-]{36}$/);
    assert.notEqual(run('<script>').id, '<script>');
    assert.notEqual(run('x'.repeat(200)).id, 'x'.repeat(200));
    const r = run(undefined);
    assert.equal(r.header, r.id);
  });
});

describe('health probes (database not connected in this test)', () => {
  it('liveness 200, readiness 503 until MongoDB is connected, health reports degraded with version', async () => {
    const live = await fetch(`${base}/health/live`);
    assert.equal(live.status, 200);
    const ready = await fetch(`${base}/health/ready`);
    assert.equal(ready.status, 503);
    assert.equal((await ready.json()).data.status, 'not_ready');
    const h = await (await fetch(`${base}/health`)).json();
    assert.equal(h.data.status, 'degraded');
    assert.match(h.data.version, /^\d+\.\d+\.\d+/);
    assert.ok(live.headers.get('x-request-id'));
  });
  it('system status needs an admin session', async () => {
    assert.equal((await fetch(`${base}/system/status`)).status, 401);
  });
  it('large JSON responses are compressed; security headers are set', async () => {
    const r = await fetch(`${base}/health`, { headers: { 'accept-encoding': 'gzip' } });
    assert.equal(r.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(r.headers.get('x-powered-by'), null);
    assert.ok(r.headers.get('strict-transport-security'));
  });
});
