import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, it } from 'node:test';
import { ControllerAdapter, assertAdapterClass } from '../src/adapters/ControllerAdapter.js';
import { MockLedControllerAdapter } from '../src/adapters/MockLedControllerAdapter.js';
import { adapterIds, createAdapters } from '../src/adapters/registry.js';
import { ConfigError, loadConfig, loadControllers } from '../src/config.js';
import { loadDotEnv } from '../src/dotenv.js';
import { cleanText, formatMessage, nearestColor, validateJob } from '../src/formatter.js';
import { createLogger, redact } from '../src/log.js';
import { PersistentQueue, backoffDelay } from '../src/queue.js';

// Phase 9 — gateway agent building blocks (no network, no hardware).
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'gw-'));
const SID = '5f1e2d3c4b5a69788796a5b4';
const LOG = '6a1e2d3c4b5a69788796a5b4';
const caps = new MockLedControllerAdapter({ settings: { colorMode: 'single_color' } }).capabilities();

describe('configuration', () => {
  const good = { GATEWAY_SERVER_URL: 'https://cc.college.edu', GATEWAY_ID: 'a'.repeat(24), GATEWAY_API_KEY: `gk_${'x'.repeat(40)}` };
  it('accepts a valid setup and keeps secrets out of plain fields', () => {
    const c = loadConfig({ ...good, CONTROLLER_SECRET_MAIN: 's3cr3t', OTHER: 'x' });
    assert.equal(c.previewHost, '127.0.0.1');
    assert.deepEqual(Object.keys(c.controllerSecrets), ['CONTROLLER_SECRET_MAIN']);
  });

  it('rejects missing ids/keys, http without permission and credentials in the URL', () => {
    assert.throws(() => loadConfig({}), (e) => e instanceof ConfigError && e.problems.length >= 3);
    assert.throws(() => loadConfig({ ...good, GATEWAY_SERVER_URL: 'http://cc.college.edu' }), /use https/);
    assert.ok(loadConfig({ ...good, GATEWAY_SERVER_URL: 'http://cc.college.edu', GATEWAY_ALLOW_INSECURE: 'true' }));
    assert.ok(loadConfig({ ...good, GATEWAY_SERVER_URL: 'http://localhost:5000' }));
    assert.throws(() => loadConfig({ ...good, GATEWAY_SERVER_URL: 'https://u:p@cc.college.edu' }), /credentials/);
    assert.throws(() => loadConfig({ ...good, MOCK_CONTROLLER_MODE: 'explode' }), /MOCK_CONTROLLER_MODE/);
  });

  it('controllers.json: only installed adapters, real screen ids, no secrets inside', () => {
    const dir = tmp();
    const f = path.join(dir, 'c.json');
    fs.writeFileSync(f, JSON.stringify({ screens: { [SID]: { adapter: 'mock', label: 'Gate', settings: { widthPx: 96 } } } }));
    assert.equal(loadControllers(f, { known: adapterIds() })[SID].adapter, 'mock');
    fs.writeFileSync(f, JSON.stringify({ screens: { [SID]: { adapter: 'huidu', settings: {} } } }));
    assert.throws(() => loadControllers(f, { known: adapterIds() }), /not installed/);
    fs.writeFileSync(f, JSON.stringify({ screens: { [SID]: { adapter: 'mock', settings: { password: 'admin' } } } }));
    assert.throws(() => loadControllers(f, { known: adapterIds() }), /put secrets in the environment/);
    fs.writeFileSync(f, JSON.stringify({ screens: { 'main-gate': { adapter: 'mock' } } }));
    assert.throws(() => loadControllers(f, { known: adapterIds() }), /not a CampusConnect screen id/);
    assert.throws(() => loadControllers(path.join(dir, 'missing.json'), { known: [] }), /file not found/);
  });

  it('.env loader never overrides existing variables', () => {
    const dir = tmp();
    fs.writeFileSync(path.join(dir, '.env'), 'A=1\nB="two words"\n# c\nC=3 # note\n');
    const env = { A: 'keep' };
    loadDotEnv(path.join(dir, '.env'), env);
    assert.deepEqual(env, { A: 'keep', B: 'two words', C: '3' });
  });
});

describe('message validation and formatting', () => {
  it('validates the job envelope', () => {
    assert.equal(validateJob({ logId: LOG, attemptId: 'a1', screen: { id: SID }, content: {} }).ok, true);
    for (const bad of [null, { logId: 'x' }, { logId: LOG, attemptId: '', screen: { id: SID }, content: {} }, { logId: LOG, attemptId: 'a', screen: {}, content: {} }]) assert.equal(validateJob(bad).ok, false);
  });

  it('formats text for the controller without changing the approved words', () => {
    const r = formatMessage({ contentType: 'scrolling_text', text: '  Exam\ttomorrow\u0007  10 AM ', displaySettings: { textColor: '#FFD400', scrollSpeed: 12, durationSeconds: 0 } }, caps);
    assert.equal(r.ok, true);
    assert.equal(r.message.text, 'Exam tomorrow 10 AM');
    assert.equal(r.message.effect, 'scroll_left');
    assert.equal(r.message.color, 'red');
    assert.equal(r.message.speed, 10);
    assert.equal(r.message.durationSeconds, 1);
    assert.match(r.warnings[0], /shown as red/);
  });

  it('rejects what the controller cannot show instead of cutting it', () => {
    assert.equal(formatMessage({ contentType: 'image', text: 'x' }, caps).code, 'UNSUPPORTED_CONTENT');
    assert.equal(formatMessage({ contentType: 'video', text: 'x' }, caps).code, 'UNSUPPORTED_CONTENT');
    assert.equal(formatMessage({ contentType: 'scrolling_text', text: '   ' }, caps).code, 'EMPTY_TEXT');
    assert.equal(formatMessage({ contentType: 'scrolling_text', text: 'x'.repeat(501) }, caps).code, 'TEXT_TOO_LONG');
  });

  it('warns about scripts the controller may not have fonts for', () => {
    const r = formatMessage({ contentType: 'static_text', text: 'రేపు పరీక్ష' }, caps);
    assert.equal(r.ok, true);
    assert.equal(r.message.effect, 'static');
    assert.match(r.warnings.join(), /non-Latin/);
    assert.equal(cleanText('a\u202eb'), 'a b', 'bidi override removed');
    assert.equal(nearestColor('#00ff00', ['red', 'green', 'yellow']), 'green');
  });
});

describe('offline queue', () => {
  it('persists jobs and reports across restarts', () => {
    const dir = tmp();
    const q = new PersistentQueue({ dir }).load();
    assert.equal(q.enqueue({ logId: LOG, screenId: SID, message: { text: 'a' } }), 'added');
    q.addReport({ logId: LOG, state: 'accepted_by_controller' });
    const again = new PersistentQueue({ dir }).load();
    assert.equal(again.depth, 1);
    assert.equal(again.outboxDepth, 1);
    assert.equal((fs.statSync(path.join(dir, 'state.json')).mode & 0o777).toString(8), '600');
  });

  it('prevents duplicates, including jobs finished earlier', () => {
    const q = new PersistentQueue({ dir: tmp() }).load();
    assert.equal(q.enqueue({ logId: LOG }), 'added');
    assert.equal(q.enqueue({ logId: LOG }), 'duplicate');
    q.finish(LOG);
    assert.equal(q.enqueue({ logId: LOG }), 'duplicate');
  });

  it('retries with exponential backoff and a limit; emergencies go first', () => {
    let t = 1000;
    const q = new PersistentQueue({ dir: tmp(), now: () => t, retry: { baseMs: 100, maxMs: 1000 }, random: () => 0 }).load();
    q.enqueue({ logId: 'a'.repeat(24), message: {} });
    q.enqueue({ logId: 'b'.repeat(24), message: { isEmergency: true } });
    assert.equal(q.nextDue().logId, 'b'.repeat(24));
    q.begin('b'.repeat(24));
    assert.deepEqual(q.failAttempt('b'.repeat(24), 'x', 3), { retry: true, attempts: 1, delayMs: 100 });
    assert.equal(q.nextDue().logId, 'a'.repeat(24), 'b waits for its backoff');
    t += 100;
    q.begin('b'.repeat(24));
    assert.equal(q.failAttempt('b'.repeat(24), 'x', 3).delayMs, 200);
    t += 200;
    q.begin('b'.repeat(24));
    assert.deepEqual(q.failAttempt('b'.repeat(24), 'x', 3), { retry: false, attempts: 3 });
    assert.equal(q.depth, 1);
    assert.equal(backoffDelay(10, { baseMs: 100, maxMs: 1000 }, () => 1), 1200, 'capped at max + 20 % jitter');
  });

  it('full queue is refused', () => {
    const q = new PersistentQueue({ dir: tmp(), limit: 1 }).load();
    q.enqueue({ logId: 'a'.repeat(24) });
    assert.equal(q.enqueue({ logId: 'b'.repeat(24) }), 'full');
  });
});

describe('controller adapters', () => {
  it('the mock adapter implements the interface and is marked simulated', () => {
    assertAdapterClass(MockLedControllerAdapter);
    assert.equal(MockLedControllerAdapter.simulated, true);
    assert.equal(caps.displayConfirmation, false, 'a mock can never confirm a physical display');
    assert.deepEqual(adapterIds(), ['mock'], 'Phase 9 installs no real vendor adapter');
  });

  it('mock failure modes', async () => {
    const msg = { text: 'Hello' };
    assert.equal((await new MockLedControllerAdapter({ settings: { mode: 'ok' } }).send(msg, { jobId: 'j' })).accepted, true);
    const off = await new MockLedControllerAdapter({ settings: { mode: 'offline' } }).send(msg, { jobId: 'j' });
    assert.deepEqual([off.accepted, off.retryable, off.code], [false, true, 'CONTROLLER_UNREACHABLE']);
    const rej = await new MockLedControllerAdapter({ settings: { mode: 'reject' } }).send(msg, { jobId: 'j' });
    assert.deepEqual([rej.accepted, rej.retryable], [false, false]);
    const flaky = new MockLedControllerAdapter({ settings: { mode: 'flaky' } });
    await assert.rejects(flaky.send(msg, { jobId: 'j' }));
    assert.equal((await flaky.send(msg, { jobId: 'j' })).accepted, true);
  });

  it('bad adapter classes are refused', () => {
    class NoId extends ControllerAdapter {}
    assert.throws(() => assertAdapterClass(NoId), /static id/);
    assert.throws(() => assertAdapterClass(class X {}), /must extend/);
  });

  it('secrets reach adapters only through CONTROLLER_SECRET_* names', () => {
    const a = createAdapters({ [SID]: { adapter: 'mock', label: 'x', settings: {} } }, { secrets: { CONTROLLER_SECRET_A: 'pw' }, mockMode: 'slow' }).get(SID);
    assert.equal(a.secret('CONTROLLER_SECRET_A'), 'pw');
    assert.equal(a.secret('PATH'), undefined);
    assert.equal(a.mode, 'slow');
  });
});

describe('logging', () => {
  it('redacts the API key, gk_ keys and secret-looking values', () => {
    const out = redact({ msg: 'auth failed', apiKey: 'gk_abcdefghijklmnop', header: 'Authorization: Bearer zzz', custom: 'pw=hunter22' }, ['hunter22']);
    assert.ok(!out.includes('gk_abcdefghijklmnop') && !out.includes('hunter22') && !out.includes('zzz'));
    const dir = tmp();
    const lines = [];
    const log = createLogger({ dir, secrets: ['topsecret123'], console: { log: (l) => lines.push(l), warn: (l) => lines.push(l), error: (l) => lines.push(l) } });
    log.error('failed with topsecret123');
    assert.ok(!fs.readFileSync(path.join(dir, 'gateway.log'), 'utf8').includes('topsecret123'));
    assert.ok(!lines.join().includes('topsecret123'));
  });
});
