/**
 * ERP adapters (Phase 8): fetch the items of one endpoint.
 *
 *   MockErpAdapter — built-in sample data, no network. Results are always marked mock.
 *   RestErpAdapter — GET <baseUrl><path> with the connection's authentication, a timeout,
 *                    a response size limit, no redirects, JSON only, retries for temporary errors.
 *
 * Safety:
 *   - Only http(s) URLs; http only when ERP_ALLOW_HTTP=true (default outside production).
 *   - Never calls link-local / cloud metadata addresses; loopback only outside production;
 *     ERP_ALLOWED_HOSTS (if set) is an allow-list. Host names are resolved and checked.
 *   - Redirects are refused (they could point at an internal address).
 *   - Error messages are scrubbed of query strings and the secret before they leave here.
 */
import dns from 'node:dns/promises';
import net from 'node:net';
import { env } from '../../config/env.js';
import { ApiError } from '../../utils/ApiError.js';
import { extractItems, isSafePath, safeErrorMessage } from './erpPolicy.js';
import { mockResponse } from './mockErpData.js';

export class ErpError extends ApiError {
  constructor(status, code, message, { retryable = false, details } = {}) {
    super(status, code, message, details);
    this.retryable = retryable;
  }
}

// ---------------------------------------------------------------- URL safety

function ipBlocked(ip, { allowLoopback }) {
  const v4 = net.isIPv4(ip) ? ip : ip.startsWith('::ffff:') && net.isIPv4(ip.slice(7)) ? ip.slice(7) : null;
  if (v4) {
    const [a, b] = v4.split('.').map(Number);
    if (a === 169 && b === 254) return 'link-local / cloud metadata address';
    if (a === 0) return 'unspecified address';
    if (a === 127) return allowLoopback ? null : 'loopback address';
    if (a >= 224) return 'multicast/reserved address';
    return null;
  }
  const s = ip.toLowerCase();
  if (s === '::1') return allowLoopback ? null : 'loopback address';
  if (s === '::' || s.startsWith('fe80') || s.startsWith('ff')) return 'link-local/reserved address';
  if (s.startsWith('fd00:ec2')) return 'cloud metadata address';
  return null;
}

function hostAllowed(host, allowed) {
  if (!allowed.length) return true;
  return allowed.some((rule) => (rule.startsWith('*.') ? host.endsWith(rule.slice(1)) : host === rule));
}

/** Validate the base URL's shape (no network). Throws ErpError 400. */
export function assertBaseUrl(baseUrl, cfg = env.erp, isProduction = env.isProduction) {
  let url;
  try {
    url = new URL(baseUrl);
  } catch {
    throw new ErpError(400, 'ERP_URL_INVALID', 'The ERP base URL is not a valid URL');
  }
  if (!['https:', 'http:'].includes(url.protocol)) throw new ErpError(400, 'ERP_URL_INVALID', 'Only http(s) ERP URLs are supported');
  if (url.protocol === 'http:' && !cfg.allowHttp) throw new ErpError(400, 'ERP_URL_INSECURE', 'Use https:// for the ERP (set ERP_ALLOW_HTTP=true only for a trusted campus network)');
  if (url.username || url.password) throw new ErpError(400, 'ERP_URL_INVALID', 'Do not put credentials in the URL; use the authentication settings');
  if (url.search || url.hash) throw new ErpError(400, 'ERP_URL_INVALID', 'The base URL must not contain ? or #; put query parameters in the endpoint path');
  const host = url.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (!hostAllowed(host, cfg.allowedHosts)) throw new ErpError(400, 'ERP_HOST_NOT_ALLOWED', `Host ${host} is not in ERP_ALLOWED_HOSTS`);
  if (host === 'metadata.google.internal' || host === 'metadata') throw new ErpError(400, 'ERP_HOST_BLOCKED', 'This host is not allowed');
  if (net.isIP(host)) {
    const why = ipBlocked(host, { allowLoopback: !isProduction });
    if (why) throw new ErpError(400, 'ERP_HOST_BLOCKED', `The ERP URL points to a ${why}`);
  } else if (isProduction && (host === 'localhost' || host.endsWith('.localhost'))) {
    throw new ErpError(400, 'ERP_HOST_BLOCKED', 'localhost is not allowed in production');
  }
  return url;
}

async function assertResolvedHost(url, isProduction = env.isProduction) {
  const host = url.hostname.replace(/^\[|\]$/g, '');
  if (net.isIP(host)) return;
  let addrs;
  try {
    addrs = await dns.lookup(host, { all: true });
  } catch {
    throw new ErpError(502, 'ERP_UNREACHABLE', `Could not resolve the ERP host ${host}`, { retryable: true });
  }
  for (const a of addrs) {
    const why = ipBlocked(a.address, { allowLoopback: !isProduction });
    if (why) throw new ErpError(400, 'ERP_HOST_BLOCKED', `The ERP host resolves to a ${why}`);
  }
}

export function buildUrl(baseUrl, path) {
  if (!isSafePath(path)) throw new ErpError(400, 'ERP_PATH_INVALID', 'Endpoint paths must start with "/" and stay on the ERP server');
  const base = assertBaseUrl(baseUrl);
  const joined = new URL(base.toString().replace(/\/+$/, '') + path);
  if (joined.origin !== base.origin) throw new ErpError(400, 'ERP_PATH_INVALID', 'Endpoint path leaves the ERP server');
  return joined;
}

// ---------------------------------------------------------------- authentication

/** Headers for the connection's auth. `secret` is the decrypted credential (never logged). */
export function authHeaders(auth, secret) {
  switch (auth?.type) {
    case 'api_key_header':
      return { [auth.headerName || 'X-API-Key']: secret };
    case 'bearer':
      return { Authorization: `Bearer ${secret}` };
    case 'basic':
      return { Authorization: `Basic ${Buffer.from(`${auth.username}:${secret}`).toString('base64')}` };
    default:
      return {};
  }
}

// ---------------------------------------------------------------- adapters

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function readLimited(res, maxBytes) {
  const declared = Number(res.headers.get('content-length') || 0);
  if (declared > maxBytes) throw new ErpError(502, 'ERP_RESPONSE_TOO_LARGE', `The ERP response is larger than ${maxBytes} bytes`);
  const reader = res.body?.getReader?.();
  if (!reader) return Buffer.from(await res.arrayBuffer());
  const chunks = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.length;
    if (total > maxBytes) {
      await reader.cancel().catch(() => {});
      throw new ErpError(502, 'ERP_RESPONSE_TOO_LARGE', `The ERP response is larger than ${maxBytes} bytes`);
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks);
}

export class RestErpAdapter {
  /**
   * @param conn connection document (plain object ok)
   * @param secret decrypted credential or ''
   */
  constructor(conn, secret, { fetchImpl = globalThis.fetch, cfg = env.erp } = {}) {
    this.conn = conn;
    this.secret = secret || '';
    this.fetch = fetchImpl;
    this.cfg = cfg;
    this.mock = false;
  }

  async getJson(path) {
    const url = buildUrl(this.conn.baseUrl, path);
    await assertResolvedHost(url);
    const headers = { Accept: 'application/json', 'User-Agent': 'CampusConnect-ERP-Sync/1', ...authHeaders(this.conn.auth, this.secret) };
    let lastErr;
    for (let attempt = 0; attempt <= this.cfg.maxRetries; attempt += 1) {
      if (attempt) await sleep(Math.min(250 * 2 ** attempt, 2000));
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), this.cfg.timeoutMs);
      const started = Date.now();
      try {
        const res = await this.fetch(url, { method: 'GET', headers, redirect: 'manual', signal: ctrl.signal });
        if (res.status >= 300 && res.status < 400) throw new ErpError(502, 'ERP_REDIRECT_BLOCKED', `The ERP answered with a redirect (${res.status}); use the final URL`);
        if (res.status === 401 || res.status === 403) throw new ErpError(502, 'ERP_AUTH_FAILED', `The ERP rejected the credentials (${res.status})`);
        if (res.status === 404) throw new ErpError(502, 'ERP_ENDPOINT_NOT_FOUND', `The ERP has no endpoint ${url.pathname} (404)`);
        if (res.status === 429) throw new ErpError(503, 'ERP_RATE_LIMITED', 'The ERP is limiting requests (429); try later', { retryable: true });
        if (res.status >= 500) throw new ErpError(502, 'ERP_SERVER_ERROR', `The ERP returned an error (${res.status})`, { retryable: true });
        if (!res.ok) throw new ErpError(502, 'ERP_REQUEST_FAILED', `The ERP returned status ${res.status}`);
        const buf = await readLimited(res, this.cfg.maxResponseBytes);
        let body;
        try {
          body = JSON.parse(buf.toString('utf8'));
        } catch {
          throw new ErpError(502, 'ERP_INVALID_RESPONSE', 'The ERP did not return valid JSON');
        }
        return { body, latencyMs: Date.now() - started, status: res.status };
      } catch (err) {
        lastErr =
          err instanceof ErpError
            ? err
            : err?.name === 'AbortError'
              ? new ErpError(504, 'ERP_TIMEOUT', `The ERP did not answer within ${this.cfg.timeoutMs} ms`, { retryable: true })
              : new ErpError(502, 'ERP_UNREACHABLE', `Could not reach the ERP: ${safeErrorMessage(err?.cause?.code || err?.message, [this.secret])}`, { retryable: true });
        if (!lastErr.retryable) break;
      } finally {
        clearTimeout(timer);
      }
    }
    lastErr.message = safeErrorMessage(lastErr.message, [this.secret]);
    throw lastErr;
  }

  async fetchItems(endpoint) {
    const { body } = await this.getJson(endpoint.path);
    const found = extractItems(body, endpoint.itemsPath);
    if (!found.ok) throw new ErpError(502, 'ERP_INVALID_RESPONSE', found.message);
    if (found.items.length > this.cfg.maxRecordsPerEndpoint) {
      throw new ErpError(502, 'ERP_TOO_MANY_RECORDS', `The endpoint returned ${found.items.length} records (limit ${this.cfg.maxRecordsPerEndpoint}); filter it at the ERP (for example by term)`);
    }
    return found.items;
  }

  /** Connection test: one GET to testPath (or the first enabled endpoint). */
  async test() {
    const ep = (this.conn.endpoints || []).find((e) => e.enabled);
    const path = this.conn.testPath || ep?.path;
    if (!path) throw new ErpError(400, 'ERP_NO_ENDPOINTS', 'Add at least one endpoint (or a test path) before testing');
    const { body, latencyMs, status } = await this.getJson(path);
    let sample = null;
    if (!this.conn.testPath && ep) {
      const found = extractItems(body, ep.itemsPath);
      sample = found.ok ? { type: ep.type, items: found.items.length } : { type: ep.type, items: null, problem: found.message };
    }
    return { ok: true, mock: false, latencyMs, status, path, sample };
  }
}

export class MockErpAdapter {
  constructor(conn, { now = () => new Date() } = {}) {
    this.conn = conn;
    this.now = now;
    this.mock = true;
  }

  #scenario() {
    if (this.conn.mockScenario === 'auth_error') throw new ErpError(502, 'ERP_AUTH_FAILED', 'MOCK: simulated credential rejection (401)');
    if (this.conn.mockScenario === 'server_error') throw new ErpError(502, 'ERP_SERVER_ERROR', 'MOCK: simulated ERP server error (503)', { retryable: true });
  }

  async fetchItems(endpoint) {
    this.#scenario();
    return mockResponse(endpoint.type, this.now()).data;
  }

  async test() {
    this.#scenario();
    return { ok: true, mock: true, latencyMs: 0, status: 200, path: '(built-in sample data)', sample: null };
  }
}

export function createAdapter(conn, secret, opts = {}) {
  return conn.mode === 'mock' ? new MockErpAdapter(conn, opts) : new RestErpAdapter(conn, secret, opts);
}
