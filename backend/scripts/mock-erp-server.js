#!/usr/bin/env node
/**
 * MOCK ERP REST server — for development and demos ONLY (Phase 8).
 *
 * Lets you try a "rest" ERP connection end to end (real HTTP, real authentication header,
 * real failures) without a college ERP. It serves the same sample data as "mock" connections.
 * It is NOT a real ERP and does not imitate any vendor's API.
 *
 *   $env:MOCK_ERP_API_KEY = 'pick-a-long-random-value'   # optional; a random one is printed otherwise
 *   node scripts/mock-erp-server.js                       # http://localhost:5055
 *
 * Endpoints (all need header  X-API-Key: <MOCK_ERP_API_KEY>):
 *   GET /api/v1/health
 *   GET /api/v1/exams | academic-calendar | holidays | placements | departments | events | notices
 * Failure simulation:  ?fail=500  ?fail=401  ?fail=slow (answers after 20 s)  ?fail=html
 */
import crypto from 'node:crypto';
import http from 'node:http';
import { MOCK_PATHS, mockResponse } from '../src/services/erp/mockErpData.js';

const PORT = Number(process.env.MOCK_ERP_PORT || 5055);
const KEY = process.env.MOCK_ERP_API_KEY || crypto.randomBytes(18).toString('base64url');
const byPath = Object.fromEntries(Object.entries(MOCK_PATHS).map(([type, p]) => [p, type]));

function send(res, status, body, type = 'application/json') {
  res.writeHead(status, { 'Content-Type': type, 'Cache-Control': 'no-store' });
  res.end(type === 'application/json' ? JSON.stringify(body) : body);
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);
  const given = String(req.headers['x-api-key'] || '');
  const okKey = given.length === KEY.length && crypto.timingSafeEqual(Buffer.from(given), Buffer.from(KEY));
  const fail = url.searchParams.get('fail');
  console.log(`[mock-erp] ${req.method} ${url.pathname}${fail ? ` (fail=${fail})` : ''} -> key ${okKey ? 'ok' : 'REJECTED'}`);
  if (req.method !== 'GET') return send(res, 405, { error: 'GET only' });
  if (!okKey || fail === '401') return send(res, 401, { error: 'Invalid API key' });
  if (fail === '500') return send(res, 500, { error: 'Simulated server error' });
  if (fail === 'html') return send(res, 200, '<html>Maintenance</html>', 'text/html');
  const respond = () => {
    if (url.pathname === '/api/v1/health') return send(res, 200, { status: 'ok', source: 'CampusConnect MOCK ERP' });
    const type = byPath[url.pathname];
    if (!type) return send(res, 404, { error: 'Not found' });
    return send(res, 200, mockResponse(type));
  };
  if (fail === 'slow') return setTimeout(respond, 20_000);
  return respond();
});

server.listen(PORT, () => {
  console.log(`MOCK ERP (sample data, not a real ERP) on http://localhost:${PORT}`);
  if (!process.env.MOCK_ERP_API_KEY) console.log(`API key for this run: ${KEY}\n(set MOCK_ERP_API_KEY to choose your own)`);
  console.log('In CampusConnect: mode REST, base URL http://localhost:%d, auth "API key header" X-API-Key, test path /api/v1/health', PORT);
});
