// Runs WITHOUT MongoDB: verifies the API degrades gracefully when the database is down.

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import request from 'supertest';
import { createApp } from '../src/app.js';

const app = createApp();

describe('API without database', () => {
  it('GET /api/health reports degraded status and disconnected database', async () => {
    const res = await request(app).get('/api/health').expect(200);
    assert.equal(res.body.success, true);
    assert.equal(res.body.data.api, 'up');
    assert.equal(res.body.data.database, 'disconnected');
    assert.equal(res.body.data.status, 'degraded');
  });

  it('DB-backed routes return 503 instead of hanging', async () => {
    const res = await request(app).get('/api/screens').expect(503);
    assert.equal(res.body.success, false);
    assert.equal(res.body.error.code, 'SERVICE_UNAVAILABLE');
  });

  it('login returns 503 (not a crash or a false "invalid password") when the DB is down', async () => {
    const res = await request(app).post('/api/auth/login').send({ email: 'a@test.local', password: 'x' }).expect(503);
    assert.equal(res.body.error.code, 'SERVICE_UNAVAILABLE');
  });

  it('unknown routes return a consistent 404 envelope', async () => {
    const res = await request(app).get('/api/does-not-exist').expect(404);
    assert.deepEqual(Object.keys(res.body).sort(), ['error', 'success']);
    assert.equal(res.body.error.code, 'NOT_FOUND');
  });

  it('sets secure headers via helmet', async () => {
    const res = await request(app).get('/api/health');
    assert.equal(res.headers['x-content-type-options'], 'nosniff');
    assert.equal(res.headers['x-powered-by'], undefined);
  });

  it('blocks disallowed CORS origins', async () => {
    const res = await request(app).get('/api/health').set('Origin', 'https://evil.example.com');
    assert.equal(res.status, 403);
    assert.equal(res.body.error.code, 'CORS_BLOCKED');
  });

  it('rejects malformed JSON bodies with 400', async () => {
    const res = await request(app)
      .post('/api/health')
      .set('Content-Type', 'application/json')
      .send('{"broken":');
    assert.equal(res.status, 400);
  });
});
