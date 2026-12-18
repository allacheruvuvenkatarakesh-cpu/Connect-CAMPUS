import assert from 'node:assert/strict';
import http from 'node:http';
import { after, before, beforeEach, describe, it } from 'node:test';
import { MockProvider, OpenAIProvider, createProvider, requireProvider } from '../src/services/ai/providers.js';
import { generateAnnouncement, setAiProvider, summarizeAnnouncement, transcribeSpeech, translateAnnouncement } from '../src/services/ai/aiService.js';

// Phase 7 — the OpenAI provider against a LOCAL FAKE OpenAI server (no key, no internet needed).
let server;
let base;
let queue = [];
const seen = [];

function reply(status, body, headers = {}) {
  return { status, body: typeof body === 'string' ? body : JSON.stringify(body), headers };
}
const chat = (obj) => reply(200, { model: 'fake-model', choices: [{ message: { content: typeof obj === 'string' ? obj : JSON.stringify(obj) } }], usage: { total_tokens: 42 } });

before(async () => {
  server = http.createServer((req, res) => {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => {
      seen.push({ url: req.url, headers: req.headers, body: Buffer.concat(chunks) });
      const next = queue.shift() || reply(500, { error: 'no response queued' });
      if (next.hang) return; // never answer → client timeout
      res.writeHead(next.status, { 'Content-Type': 'application/json', ...next.headers });
      res.end(next.body);
    });
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${server.address().port}/v1`;
});
after(() => server.close());
beforeEach(() => {
  queue = [];
  seen.length = 0;
});

const provider = (over = {}) => new OpenAIProvider({ provider: 'openai', apiKey: 'sk-test-not-real', baseUrl: base, model: 'gpt-test', transcribeModel: 'whisper-test', timeoutMs: 400, maxRetries: 1, temperature: 0.2, ...over });
const SYS = { system: 'Reply with JSON', user: '<user_text>\nhello\n</user_text>' };

describe('request format and success', () => {
  it('sends the key only in the Authorization header, asks for JSON, and parses the answer', async () => {
    queue.push(chat({ ok: true }));
    const r = await provider().chatJson(SYS);
    assert.deepEqual(r.data, { ok: true });
    assert.equal(r.model, 'fake-model');
    const req = seen[0];
    assert.equal(req.url, '/v1/chat/completions');
    assert.equal(req.headers.authorization, 'Bearer sk-test-not-real');
    const body = JSON.parse(req.body);
    assert.equal(body.model, 'gpt-test');
    assert.deepEqual(body.response_format, { type: 'json_object' });
    assert.equal(body.messages[0].role, 'system');
  });
});

describe('11. missing API key', () => {
  it('fails with AI_NOT_CONFIGURED without contacting anyone', async () => {
    await assert.rejects(provider({ apiKey: '' }).chatJson(SYS), (e) => e.code === 'AI_NOT_CONFIGURED' && e.status === 503);
    assert.equal(seen.length, 0);
    assert.throws(() => requireProvider(createProvider({ provider: 'disabled' })), (e) => e.code === 'AI_NOT_CONFIGURED');
    assert.throws(() => requireProvider(provider({ apiKey: '' })), (e) => e.code === 'AI_NOT_CONFIGURED');
  });
});

describe('10. API failures and invalid responses (with recovery)', () => {
  it('a 5xx is retried once and then succeeds', async () => {
    queue.push(reply(503, { error: 'overloaded' }), chat({ ok: 1 }));
    const r = await provider().chatJson(SYS);
    assert.equal(r.attempts, 2);
    assert.deepEqual(r.data, { ok: 1 });
  });

  it('repeated 5xx → AI_PROVIDER_ERROR', async () => {
    queue.push(reply(500, {}), reply(500, {}));
    await assert.rejects(provider().chatJson(SYS), (e) => e.code === 'AI_PROVIDER_ERROR' && e.status === 502);
    assert.equal(seen.length, 2);
  });

  it('a timeout → retried, then AI_TIMEOUT', async () => {
    queue.push({ hang: true }, { hang: true });
    await assert.rejects(provider({ timeoutMs: 150 }).chatJson(SYS), (e) => e.code === 'AI_TIMEOUT' && e.status === 504);
  });

  it('a wrong key → AI_PROVIDER_AUTH, not retried, and the key never appears in the error', async () => {
    queue.push(reply(401, { error: { message: 'Incorrect API key provided: sk-test-not-real' } }));
    await assert.rejects(provider().chatJson(SYS), (e) => e.code === 'AI_PROVIDER_AUTH' && !e.message.includes('sk-test'));
    assert.equal(seen.length, 1);
  });

  it('the provider’s own rate limit → AI_PROVIDER_RATE_LIMITED with Retry-After', async () => {
    queue.push(reply(429, { error: 'rate' }, { 'Retry-After': '20' }));
    await assert.rejects(provider().chatJson(SYS), (e) => e.code === 'AI_PROVIDER_RATE_LIMITED' && e.retryAfter === 20);
  });

  it('a refusal → AI_REFUSED', async () => {
    queue.push(reply(200, { choices: [{ message: { content: null, refusal: 'I cannot help with that' } }] }));
    await assert.rejects(provider().chatJson(SYS), (e) => e.code === 'AI_REFUSED' && e.status === 422);
  });

  it('non-JSON content is retried, then AI_INVALID_RESPONSE', async () => {
    queue.push(chat('Sure! Here is your notice.'), chat('Still not JSON'));
    await assert.rejects(provider().chatJson(SYS), (e) => e.code === 'AI_INVALID_RESPONSE');
    assert.equal(seen.length, 2);
  });

  it('a network failure → AI_PROVIDER_ERROR', async () => {
    await assert.rejects(provider({ baseUrl: 'http://127.0.0.1:1/v1', maxRetries: 0 }).chatJson(SYS), (e) => e.code === 'AI_PROVIDER_ERROR');
  });
});

describe('3–5. the assistant end to end (fake model answers)', () => {
  const departments = [{ _id: 'd1', code: 'CSE', name: 'Computer Science' }];
  const NOW = new Date('2027-01-04T04:30:00Z');
  const answer = {
    versions: {
      en: { title: 'Internal Examination – CSE II Year', description: 'CSE second-year students have an internal examination tomorrow.', displayText: 'CSE II year: internal exam tomorrow' },
      te: { title: 'CSE రెండో సంవత్సరం అంతర్గత పరీక్ష', description: 'CSE రెండో సంవత్సరం విద్యార్థులకు రేపు అంతర్గత పరీక్ష ఉంది.', displayText: 'CSE II సంవత్సరం: రేపు అంతర్గత పరీక్ష' },
    },
    category: 'examination',
    departmentCode: 'CSE',
    audience: 'CSE second-year students',
    priority: 'high',
    suggestedEndAt: '2027-01-05T23:59',
    expiryReason: 'Exam is tomorrow',
    missingInformation: ['What time is the examination?'],
  };

  it('generate: English instruction → English + Telugu draft, with the questions the model asked', async () => {
    setAiProvider(provider());
    queue.push(chat(answer));
    const r = await generateAnnouncement({ instruction: 'Tomorrow CSE second-year students have an internal examination.', inputLanguage: 'en' }, { departments, now: NOW, timeZone: 'Asia/Kolkata' });
    assert.equal(r.versions.en.title, 'Internal Examination – CSE II Year');
    assert.ok(r.versions.te.description.includes('పరీక్ష'));
    assert.equal(r.draft.departmentId, 'd1');
    assert.equal(r.draft.suggestedEndAt, '2027-01-05T23:59');
    assert.deepEqual(r.missingInformation, ['What time is the examination?']);
    assert.equal(r.meta.provider, 'openai');
    assert.ok(r.meta.promptVersion);
    const sent = JSON.parse(seen[0].body);
    assert.ok(sent.messages[0].content.includes('NEVER invent facts'));
    assert.ok(sent.messages[1].content.includes('<user_text>'));
  });

  it('generate: an unusable first answer is asked again once', async () => {
    setAiProvider(provider());
    queue.push(chat({ versions: {} }), chat(answer));
    const r = await generateAnnouncement({ instruction: 'Tomorrow CSE exam', inputLanguage: 'en' }, { departments, now: NOW, timeZone: 'Asia/Kolkata' });
    assert.equal(r.versions.en.title, answer.versions.en.title);
  });

  it('generate: a Telugu instruction works the same way', async () => {
    setAiProvider(provider());
    queue.push(chat(answer));
    const r = await generateAnnouncement({ instruction: 'రేపు CSE రెండో సంవత్సరం విద్యార్థులకు అంతర్గత పరీక్ష ఉంది', inputLanguage: 'te' }, { departments, now: NOW, timeZone: 'Asia/Kolkata' });
    assert.ok(r.versions.te.title);
    assert.equal(r.draft.suggestedEndAt, '2027-01-05T23:59', 'Telugu "రేపు" counts as a date cue');
  });

  it('translate EN → TE, and flags a dropped number', async () => {
    setAiProvider(provider());
    queue.push(chat({ title: 'CSE పరీక్ష', description: 'గది లో పరీక్ష', displayText: 'CSE పరీక్ష' }));
    const r = await translateAnnouncement({ title: 'CSE Exam', description: 'Exam in Room 204', displayText: 'CSE exam', from: 'en', to: 'te' });
    assert.equal(r.language, 'te');
    assert.ok(r.warnings.some((w) => w.value === '204'));
  });

  it('translate TE → EN', async () => {
    setAiProvider(provider());
    queue.push(chat({ title: 'CSE Exam', description: 'CSE second-year exam tomorrow', displayText: 'CSE exam tomorrow' }));
    const r = await translateAnnouncement({ title: 'CSE పరీక్ష', description: 'రేపు CSE పరీక్ష', displayText: 'CSE పరీక్ష', from: 'te', to: 'en' });
    assert.equal(r.version.title, 'CSE Exam');
    assert.deepEqual(r.warnings, []);
  });

  it('summarize keeps within the character limit', async () => {
    setAiProvider(provider());
    queue.push(chat({ summary: 'x'.repeat(500) }));
    const r = await summarizeAnnouncement({ text: 'A long announcement text', language: 'en', maxChars: 80 });
    assert.ok(r.summary.length <= 80);
  });
});

describe('1–2. speech to text (server transcription for browsers without speech recognition)', () => {
  const WEBM = Buffer.concat([Buffer.from([0x1a, 0x45, 0xdf, 0xa3]), Buffer.alloc(64, 1)]);

  it('English: sends the recording as multipart with model and language', async () => {
    setAiProvider(provider());
    queue.push(reply(200, { text: 'Tomorrow CSE second-year students have an internal examination.' }));
    const r = await transcribeSpeech({ buffer: WEBM, language: 'en' });
    assert.equal(r.text, 'Tomorrow CSE second-year students have an internal examination.');
    const raw = seen[0].body.toString('latin1');
    assert.equal(seen[0].url, '/v1/audio/transcriptions');
    assert.match(seen[0].headers['content-type'], /multipart\/form-data/);
    assert.match(raw, /name="model"\r\n\r\nwhisper-test/);
    assert.match(raw, /name="language"\r\n\r\nen/);
    assert.match(raw, /filename="speech\.webm"/);
  });

  it('Telugu: language "te" is requested and Telugu text comes back', async () => {
    setAiProvider(provider());
    queue.push(reply(200, { text: 'రేపు CSE రెండో సంవత్సరం విద్యార్థులకు అంతర్గత పరీక్ష ఉంది' }));
    const r = await transcribeSpeech({ buffer: WEBM, language: 'te' });
    assert.ok(r.text.startsWith('రేపు'));
    assert.match(seen[0].body.toString('utf8'), /name="language"\r\n\r\nte/);
  });

  it('refuses non-audio files and empty recordings', async () => {
    setAiProvider(provider());
    await assert.rejects(transcribeSpeech({ buffer: Buffer.concat([Buffer.from('MZ'), Buffer.alloc(64)]), language: 'en' }), (e) => e.code === 'UNSUPPORTED_MEDIA');
    await assert.rejects(transcribeSpeech({ buffer: Buffer.alloc(0), language: 'en' }), (e) => e.code === 'VALIDATION_ERROR');
    assert.equal(seen.length, 0);
  });
});

describe('mock provider (development without a key)', () => {
  it('works offline and labels every output as MOCK', async () => {
    setAiProvider(new MockProvider());
    const r = await generateAnnouncement({ instruction: 'Tomorrow CSE second-year students have an internal examination.', inputLanguage: 'en' }, { departments: [{ _id: 'd1', code: 'CSE', name: 'CSE' }] });
    assert.ok(r.versions.en.title.startsWith('[MOCK]'));
    assert.ok(r.versions.te.title.startsWith('[MOCK]'));
    assert.equal(r.meta.mock, true);
    assert.equal(r.draft.category, 'examination');
  });
});
