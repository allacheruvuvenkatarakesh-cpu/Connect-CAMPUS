import assert from 'node:assert/strict';
import http from 'node:http';
import { after, before, describe, it } from 'node:test';
import { MockErpAdapter, RestErpAdapter, assertBaseUrl, authHeaders } from '../src/services/erp/erpClient.js';

// Phase 8 — the REST ERP client against a LOCAL fake ERP server (no real ERP, no internet).
// Covers: successful connection (1), invalid credentials (2), failed requests (3), timeouts,
// redirects, bad JSON, oversized responses and URL safety.

const KEY = 'test-erp-key-7f3a9c';
let hits = [];
let plan = {}; // path -> list of responses to return in order
const fake = http.createServer((req, res) => {
  hits.push({ path: req.url, headers: req.headers });
  const queue = plan[req.url.split('?')[0]];
  const next = (queue && queue.length ? queue.shift() : null) || { status: 200, body: { data: [] } };
  if (next.delayMs) {
    setTimeout(() => send(), next.delayMs);
  } else send();
  function send() {
    if (res.writableEnded) return;
    if (next.auth !== false && req.headers['x-api-key'] !== KEY && !next.noAuth) {
      res.writeHead(401, { 'Content-Type': 'application/json' });
      return res.end('{"error":"bad key"}');
    }
    res.writeHead(next.status, { 'Content-Type': next.type || 'application/json', ...(next.headers || {}) });
    res.end(typeof next.body === 'string' ? next.body : JSON.stringify(next.body));
  }
});
let base;
before(async () => {
  await new Promise((r) => fake.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${fake.address().port}`;
});
after(() => fake.close());

const cfg = { allowHttp: true, allowedHosts: [], timeoutMs: 300, maxRetries: 1, maxResponseBytes: 2000, maxRecordsPerEndpoint: 5 };
const conn = (over = {}) => ({ mode: 'rest', baseUrl: base, testPath: '', auth: { type: 'api_key_header', headerName: 'X-API-Key' }, endpoints: [{ type: 'exam', path: '/exams', enabled: true, itemsPath: '' }], ...over });
const adapter = (c = conn(), secret = KEY) => new RestErpAdapter(c, secret, { cfg });
const reset = (p = {}) => {
  hits = [];
  plan = p;
};

describe('1. successful connection', () => {
  it('fetches items with the API key header', async () => {
    reset({ '/exams': [{ status: 200, body: { data: [{ externalId: 'E1' }, { externalId: 'E2' }] } }] });
    const items = await adapter().fetchItems({ type: 'exam', path: '/exams', itemsPath: '' });
    assert.equal(items.length, 2);
    assert.equal(hits[0].headers['x-api-key'], KEY);
    assert.equal(hits[0].headers.accept, 'application/json');
  });

  it('test() reports latency and the number of items found', async () => {
    reset({ '/exams': [{ status: 200, body: [{ externalId: 'E1' }] }] });
    const r = await adapter().test();
    assert.equal(r.ok, true);
    assert.equal(r.mock, false);
    assert.deepEqual(r.sample, { type: 'exam', items: 1 });
  });

  it('builds bearer and basic headers', () => {
    assert.deepEqual(authHeaders({ type: 'bearer' }, 't0k'), { Authorization: 'Bearer t0k' });
    assert.deepEqual(authHeaders({ type: 'basic', username: 'u' }, 'p'), { Authorization: `Basic ${Buffer.from('u:p').toString('base64')}` });
    assert.deepEqual(authHeaders({ type: 'none' }, 'x'), {});
  });

  it('follows itemsPath', async () => {
    reset({ '/exams': [{ status: 200, body: { result: { rows: [{ externalId: 'E1' }] } } }] });
    assert.equal((await adapter().fetchItems({ type: 'exam', path: '/exams', itemsPath: 'result.rows' })).length, 1);
  });
});

describe('2. invalid credentials', () => {
  it('401 → ERP_AUTH_FAILED, not retried, key never in the message', async () => {
    reset();
    await assert.rejects(adapter(conn(), 'wrong-key-value').fetchItems({ type: 'exam', path: '/exams' }), (e) => e.code === 'ERP_AUTH_FAILED' && !e.retryable && !e.message.includes('wrong-key-value'));
    assert.equal(hits.length, 1);
  });
});

describe('3. failed API requests', () => {
  it('5xx is retried, then ERP_SERVER_ERROR (retryable)', async () => {
    reset({ '/exams': [{ status: 503, body: {} }, { status: 500, body: {} }] });
    await assert.rejects(adapter().fetchItems({ type: 'exam', path: '/exams' }), (e) => e.code === 'ERP_SERVER_ERROR' && e.retryable);
    assert.equal(hits.length, 2);
  });

  it('5xx then success recovers within the same call', async () => {
    reset({ '/exams': [{ status: 502, body: {} }, { status: 200, body: [{ externalId: 'E9' }] }] });
    assert.equal((await adapter().fetchItems({ type: 'exam', path: '/exams' })).length, 1);
  });

  it('timeout → ERP_TIMEOUT', async () => {
    reset({ '/exams': [{ status: 200, body: [], delayMs: 800 }, { status: 200, body: [], delayMs: 800 }] });
    await assert.rejects(adapter().fetchItems({ type: 'exam', path: '/exams' }), (e) => e.code === 'ERP_TIMEOUT' && e.retryable);
  });

  it('404, HTML instead of JSON, missing list, too many records, too large', async () => {
    reset({ '/nope': [{ status: 404, body: {} }] });
    await assert.rejects(adapter().fetchItems({ type: 'exam', path: '/nope' }), { code: 'ERP_ENDPOINT_NOT_FOUND' });
    reset({ '/exams': [{ status: 200, body: '<html>maintenance</html>', type: 'text/html' }] });
    await assert.rejects(adapter().fetchItems({ type: 'exam', path: '/exams' }), { code: 'ERP_INVALID_RESPONSE' });
    reset({ '/exams': [{ status: 200, body: { data: { exams: 3 } } }] });
    await assert.rejects(adapter().fetchItems({ type: 'exam', path: '/exams' }), { code: 'ERP_INVALID_RESPONSE' });
    reset({ '/exams': [{ status: 200, body: Array.from({ length: 6 }, (_, i) => ({ externalId: `E${i}` })) }] });
    await assert.rejects(adapter().fetchItems({ type: 'exam', path: '/exams' }), { code: 'ERP_TOO_MANY_RECORDS' });
    reset({ '/exams': [{ status: 200, body: { data: ['x'.repeat(5000)] } }] });
    await assert.rejects(adapter().fetchItems({ type: 'exam', path: '/exams' }), { code: 'ERP_RESPONSE_TOO_LARGE' });
  });

  it('redirects are refused (they could point inside the network)', async () => {
    reset({ '/exams': [{ status: 302, body: '', headers: { Location: 'http://169.254.169.254/latest/meta-data' } }] });
    await assert.rejects(adapter().fetchItems({ type: 'exam', path: '/exams' }), { code: 'ERP_REDIRECT_BLOCKED' });
    assert.equal(hits.length, 1);
  });

  it('unreachable host → ERP_UNREACHABLE (retryable)', async () => {
    const dead = new RestErpAdapter(conn({ baseUrl: 'http://127.0.0.1:1' }), KEY, { cfg });
    await assert.rejects(dead.fetchItems({ type: 'exam', path: '/exams' }), (e) => e.code === 'ERP_UNREACHABLE' && e.retryable);
  });
});

describe('URL safety', () => {
  it('blocks metadata and link-local addresses, credentials in URLs and path tricks', () => {
    assert.throws(() => assertBaseUrl('http://169.254.169.254', cfg, false), { code: 'ERP_HOST_BLOCKED' });
    assert.throws(() => assertBaseUrl('http://metadata.google.internal', cfg, false), { code: 'ERP_HOST_BLOCKED' });
    assert.throws(() => assertBaseUrl('https://user:pw@erp.example.edu', cfg, false), { code: 'ERP_URL_INVALID' });
    assert.throws(() => assertBaseUrl('ftp://erp.example.edu', cfg, false), { code: 'ERP_URL_INVALID' });
    assert.throws(() => assertBaseUrl('https://erp.example.edu/api?key=1', cfg, false), { code: 'ERP_URL_INVALID' });
  });

  it('https-only unless http is allowed; loopback only outside production; allow-list', () => {
    assert.throws(() => assertBaseUrl('http://erp.example.edu', { ...cfg, allowHttp: false }, true), { code: 'ERP_URL_INSECURE' });
    assert.throws(() => assertBaseUrl('https://127.0.0.1', cfg, true), { code: 'ERP_HOST_BLOCKED' });
    assert.ok(assertBaseUrl('http://127.0.0.1:5055', cfg, false));
    assert.throws(() => assertBaseUrl('https://other.example.com', { ...cfg, allowedHosts: ['erp.college.edu', '*.college.edu'] }, true), { code: 'ERP_HOST_NOT_ALLOWED' });
    assert.ok(assertBaseUrl('https://api.college.edu', { ...cfg, allowedHosts: ['*.college.edu'] }, true));
  });

  it('endpoint paths cannot leave the ERP server', async () => {
    await assert.rejects(adapter().fetchItems({ type: 'exam', path: '//evil.example/x' }), { code: 'ERP_PATH_INVALID' });
    await assert.rejects(adapter().fetchItems({ type: 'exam', path: '/a/../../b' }), { code: 'ERP_PATH_INVALID' });
  });
});

describe('mock adapter', () => {
  it('returns sample data offline and is always marked mock', async () => {
    const m = new MockErpAdapter({ mode: 'mock', mockScenario: 'normal' });
    assert.ok((await m.fetchItems({ type: 'holiday' })).length >= 2);
    const t = await m.test();
    assert.equal(t.mock, true);
  });

  it('simulates credential and server failures', async () => {
    await assert.rejects(new MockErpAdapter({ mockScenario: 'auth_error' }).test(), { code: 'ERP_AUTH_FAILED' });
    await assert.rejects(new MockErpAdapter({ mockScenario: 'server_error' }).fetchItems({ type: 'exam' }), (e) => e.code === 'ERP_SERVER_ERROR' && e.retryable);
  });
});
