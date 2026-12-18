import assert from 'node:assert/strict';
import http from 'node:http';
import { after, before, describe, it } from 'node:test';
import request from 'supertest';

// Phase 7 — AI assistant over HTTP: permissions, generation, translation, drafts, the
// human-review gate, approval workflow, failures, missing key and rate limiting.
// The "OpenAI" here is a LOCAL FAKE server, so no key or internet is needed.

// ---- fake OpenAI (must exist before the app reads its environment)
const queue = [];
const fake = http.createServer((req, res) => {
  const chunks = [];
  req.on('data', (c) => chunks.push(c));
  req.on('end', () => {
    const next = queue.shift() || { status: 200, body: { model: 'fake', choices: [{ message: { content: JSON.stringify(GOOD) } }] } };
    res.writeHead(next.status, { 'Content-Type': 'application/json' });
    res.end(typeof next.body === 'string' ? next.body : JSON.stringify(next.body));
  });
});
await new Promise((r) => fake.listen(0, '127.0.0.1', r));
process.env.AI_PROVIDER = 'openai';
process.env.OPENAI_API_KEY = 'sk-test-integration-not-real';
process.env.OPENAI_BASE_URL = `http://127.0.0.1:${fake.address().port}/v1`;
process.env.OPENAI_MODEL = 'gpt-fake';
process.env.AI_RATE_LIMIT_PER_MINUTE = '20';
process.env.AI_MAX_RETRIES = '1';

const GOOD = {
  versions: {
    en: { title: 'Internal Examination – CSE II Year', description: 'CSE second-year students have an internal examination tomorrow.', displayText: 'CSE II year: internal examination tomorrow' },
    te: { title: 'CSE రెండో సంవత్సరం అంతర్గత పరీక్ష', description: 'CSE రెండో సంవత్సరం విద్యార్థులకు రేపు అంతర్గత పరీక్ష ఉంది.', displayText: 'CSE II సంవత్సరం: రేపు అంతర్గత పరీక్ష' },
  },
  category: 'examination',
  departmentCode: 'CSE',
  audience: 'CSE second-year students',
  priority: 'high',
  suggestedEndAt: null,
  missingInformation: ['What time is the examination?'],
};
const chat = (obj) => ({ status: 200, body: { model: 'fake', choices: [{ message: { content: typeof obj === 'string' ? obj : JSON.stringify(obj) } }] } });

const { createApp } = await import('../src/app.js');
const { env } = await import('../src/config/env.js');
const { Announcement, AuditLog, Campus, Department, Screen } = await import('../src/models/index.js');
const { createProvider } = await import('../src/services/ai/providers.js');
const { getAiProvider, setAiProvider } = await import('../src/services/ai/aiService.js');
const { bearer, createUser, startDb, stopDb } = await import('./helpers/testUtils.js');

const app = createApp();
const u = {};
let screen;
const INSTRUCTION = 'Tomorrow CSE second-year students have an internal examination.';
const gen = (user, body = {}) => request(app).post('/api/ai/generate-announcement').set(bearer(user)).send({ instruction: INSTRUCTION, ...body });
const inHours = (h) => new Date(Date.now() + h * 3600e3).toISOString();

before(async () => {
  await startDb();
  const campus = await Campus.create({ name: 'AI College', code: 'AIC' });
  const cse = await Department.create({ name: 'Computer Science and Engineering', code: 'CSE', campus: campus._id });
  screen = await Screen.create({ name: 'CSE Board', code: 'AI-CSE', slug: 'ai-cse', campus: campus._id, departments: [cse._id], dimensions: { widthPx: 384, heightPx: 96 } });
  u.staff = await createUser({ role: 'staff', email: 'staff@ai.local', department: cse._id, campus: campus._id });
  u.staffRL = await createUser({ role: 'staff', email: 'ratelimit@ai.local', department: cse._id, campus: campus._id });
  u.admin = await createUser({ role: 'super_admin', email: 'admin@ai.local' });
  u.principal = await createUser({ role: 'principal', email: 'principal@ai.local' });
  u.operator = await createUser({ role: 'led_operator', email: 'operator@ai.local' });
  u.viewer = await createUser({ role: 'viewer', email: 'viewer@ai.local' });
});

after(async () => {
  await stopDb();
  fake.close();
});

describe('9. unauthorized access', () => {
  it('only Staff and Super Admin may use the assistant', async () => {
    await request(app).get('/api/ai/status').expect(401);
    for (const who of ['viewer', 'operator', 'principal']) {
      await request(app).get('/api/ai/status').set(bearer(u[who])).expect(403);
      await gen(u[who]).expect(403);
    }
    await request(app).get('/api/ai/status').set(bearer(u.admin)).expect(200);
  });

  it('status never reveals the API key', async () => {
    const r = await request(app).get('/api/ai/status').set(bearer(u.staff)).expect(200);
    assert.equal(r.body.data.enabled, true);
    assert.equal(r.body.data.provider, 'openai');
    assert.ok(!JSON.stringify(r.body).includes('sk-test'));
  });
});

describe('3. text-based generation', () => {
  it('returns a bilingual draft and creates NOTHING', async () => {
    const before = await Announcement.countDocuments();
    const r = await gen(u.staff).expect(200);
    const d = r.body.data;
    assert.equal(d.versions.en.title, GOOD.versions.en.title);
    assert.ok(d.versions.te.title.includes('పరీక్ష'));
    assert.equal(d.draft.category, 'examination');
    assert.equal(d.draft.departmentCode, 'CSE');
    assert.equal(d.draft.suggestedEndAt, null, 'no date was given → no expiry');
    assert.deepEqual(d.missingInformation, ['What time is the examination?']);
    assert.equal(d.originalText, INSTRUCTION);
    assert.equal(await Announcement.countDocuments(), before, 'the AI never saves, submits or publishes');
    const audit = await AuditLog.findOne({ action: 'ai.generate' }).lean();
    assert.equal(audit.metadata.provider, 'openai');
    assert.ok(!JSON.stringify(audit).includes('internal examination'), 'the text itself is not stored in the audit log');
  });

  it('validates input', async () => {
    const r = await gen(u.staff, { instruction: 'hi' }).expect(400);
    assert.equal(r.body.error.code, 'VALIDATION_ERROR');
    await gen(u.staff, { inputLanguage: 'hi' }).expect(400);
    await gen(u.staff, { status: 'published' }).expect(400); // strict schema: no smuggled fields
  });
});

describe('4–5. translation', () => {
  it('English → Telugu', async () => {
    queue.push(chat({ title: 'CSE పరీక్ష', description: 'రేపు CSE పరీక్ష', displayText: 'CSE పరీక్ష రేపు' }));
    const r = await request(app).post('/api/ai/translate').set(bearer(u.staff)).send({ title: 'CSE Exam', description: 'CSE exam tomorrow', displayText: 'CSE exam tomorrow', from: 'en', to: 'te' }).expect(200);
    assert.equal(r.body.data.language, 'te');
    assert.ok(r.body.data.version.title.includes('పరీక్ష'));
  });

  it('Telugu → English', async () => {
    queue.push(chat({ title: 'CSE Exam', description: 'CSE exam tomorrow', displayText: 'CSE exam tomorrow' }));
    const r = await request(app).post('/api/ai/translate').set(bearer(u.staff)).send({ title: 'CSE పరీక్ష', description: 'రేపు CSE పరీక్ష', displayText: 'CSE పరీక్ష', from: 'te', to: 'en' }).expect(200);
    assert.equal(r.body.data.version.title, 'CSE Exam');
    await request(app).post('/api/ai/translate').set(bearer(u.staff)).send({ title: 'x', from: 'en', to: 'en' }).expect(400);
  });
});

describe('6–8. editing, drafts and the approval workflow', () => {
  let id;
  const aiDraft = (over = {}) => ({
    title: GOOD.versions.en.title,
    description: GOOD.versions.en.description,
    category: 'examination',
    priority: 'high',
    content: { text: `${GOOD.versions.en.displayText} | ${GOOD.versions.te.displayText}` },
    targetScreens: [String(screen._id)],
    startAt: inHours(1),
    endAt: inHours(30),
    originalText: INSTRUCTION,
    generatedByAI: true,
    primaryLanguage: 'both',
    languageVersions: { en: GOOD.versions.en, te: GOOD.versions.te },
    aiGeneration: { provider: 'openai', model: 'gpt-fake', promptVersion: 'p7', inputMode: 'voice', inputLanguage: 'en', missingInformation: ['What time?'] },
    ...over,
  });

  it('7. saves an AI draft with its original text and both language versions (status draft)', async () => {
    const r = await request(app).post('/api/announcements').set(bearer(u.staff)).send(aiDraft()).expect(201);
    id = r.body.data._id;
    assert.equal(r.body.data.status, 'draft');
    assert.equal(r.body.data.generatedByAI, true);
    assert.equal(r.body.data.originalText, INSTRUCTION);
    assert.equal(r.body.data.languageVersions.te.text, GOOD.versions.te.displayText);
    assert.equal(r.body.data.aiGenerationMetadata.inputMode, 'voice');
    assert.equal(r.body.data.aiGenerationMetadata.humanVerifiedAt, null);
  });

  it('8. cannot be submitted until a person confirms the review', async () => {
    const r = await request(app).post(`/api/announcements/${id}/submit`).set(bearer(u.staff)).expect(400);
    assert.equal(r.body.error.code, 'SUBMISSION_INCOMPLETE');
    assert.ok(r.body.error.details.some((d) => d.field === 'aiReview'));
  });

  it('6. editing after a review clears the review, and the AI flag cannot be switched off', async () => {
    const reviewed = await request(app).put(`/api/announcements/${id}`).set(bearer(u.staff)).send({ aiReviewConfirmed: true }).expect(200);
    assert.ok(reviewed.body.data.aiGenerationMetadata.humanVerifiedAt);
    const edited = await request(app).put(`/api/announcements/${id}`).set(bearer(u.staff)).send({ languageVersions: { te: { ...GOOD.versions.te, title: 'సవరించిన శీర్షిక' } }, generatedByAI: false }).expect(200);
    assert.equal(edited.body.data.aiGenerationMetadata.humanVerifiedAt, null);
    assert.equal(edited.body.data.aiGenerationMetadata.editedAfterGeneration, true);
    assert.equal(edited.body.data.generatedByAI, true);
    assert.equal(edited.body.data.languageVersions.te.title, 'సవరించిన శీర్షిక');
    assert.equal(edited.body.data.languageVersions.en.title, GOOD.versions.en.title, 'the other version is untouched');
  });

  it('8. after review it goes to the Principal like any announcement — never straight to the screens', async () => {
    await request(app).put(`/api/announcements/${id}`).set(bearer(u.staff)).send({ aiReviewConfirmed: true }).expect(200);
    const s = await request(app).post(`/api/announcements/${id}/submit`).set(bearer(u.staff)).expect(200);
    assert.equal(s.body.data.status, 'pending');
    // staff can never publish (Phase 4 rule unchanged)
    await request(app).post('/api/display/publish').set(bearer(u.staff)).send({ announcementId: id, screenIds: [String(screen._id)] }).expect(403);
    const seen = await request(app).get(`/api/announcements/${id}`).set(bearer(u.principal)).expect(200);
    assert.ok(seen.body.data.languageVersions.te.title, 'the approver sees both versions');
  });

  it('validate-announcement works without any AI call', async () => {
    const r = await request(app).post('/api/ai/validate-announcement').set(bearer(u.staff)).send({ title: 'Exam', displayText: 'Exam at [time]', endAt: inHours(5) }).expect(200);
    assert.equal(r.body.data.ok, false);
    assert.ok(r.body.data.issues.some((i) => i.field === 'displayText'));
  });
});

describe('10. invalid AI responses and API failures, with recovery', () => {
  it('unreadable answers → 502 AI_INVALID_RESPONSE; the next request works again', async () => {
    queue.push(chat('Here is the announcement!'), chat('still prose'));
    const r = await gen(u.staff).expect(502);
    assert.equal(r.body.error.code, 'AI_INVALID_RESPONSE');
    await gen(u.staff).expect(200);
  });

  it('provider errors → 502 AI_PROVIDER_ERROR, audited as failures', async () => {
    queue.push({ status: 500, body: {} }, { status: 500, body: {} });
    const r = await request(app).post('/api/ai/summarize').set(bearer(u.admin)).send({ text: 'A long announcement about the examination', language: 'en' }).expect(502);
    assert.equal(r.body.error.code, 'AI_PROVIDER_ERROR');
    assert.ok(await AuditLog.exists({ action: 'ai.summarize', outcome: 'failure' }));
  });

  it('a wrong key at the provider → AI_PROVIDER_AUTH without leaking the key', async () => {
    queue.push({ status: 401, body: { error: { message: 'Incorrect API key provided: sk-test-integration-not-real' } } });
    const r = await request(app).post('/api/ai/summarize').set(bearer(u.admin)).send({ text: 'Another announcement text', language: 'te' }).expect(502);
    assert.equal(r.body.error.code, 'AI_PROVIDER_AUTH');
    assert.ok(!JSON.stringify(r.body).includes('sk-test'));
  });
});

describe('11. missing API key', () => {
  it('AI endpoints answer 503 AI_NOT_CONFIGURED; manual work and validation still function', async () => {
    const real = getAiProvider();
    setAiProvider(createProvider({ ...env.ai, apiKey: '' }));
    try {
      const s = await request(app).get('/api/ai/status').set(bearer(u.admin)).expect(200);
      assert.equal(s.body.data.enabled, false);
      assert.match(s.body.data.reason, /OPENAI_API_KEY/);
      const r = await request(app).post('/api/ai/translate').set(bearer(u.admin)).send({ title: 'Exam', from: 'en', to: 'te' }).expect(503);
      assert.equal(r.body.error.code, 'AI_NOT_CONFIGURED');
      await request(app).post('/api/ai/validate-announcement').set(bearer(u.admin)).send({ title: 'Exam notice', displayText: 'Exam' }).expect(200);
      await request(app).post('/api/announcements').set(bearer(u.staff)).send({ title: 'Typed by hand', category: 'general', content: { text: 'Hand-written notice' } }).expect(201);
    } finally {
      setAiProvider(real);
    }
  });
});

describe('voice (server transcription)', () => {
  it('transcribes a recording and refuses non-audio', async () => {
    queue.push({ status: 200, body: { text: 'రేపు CSE పరీక్ష' } });
    const WEBM = Buffer.concat([Buffer.from([0x1a, 0x45, 0xdf, 0xa3]), Buffer.alloc(64, 1)]);
    const r = await request(app).post('/api/ai/transcribe').set(bearer(u.admin)).set('Content-Type', 'audio/webm').set('X-Speech-Language', 'te').send(WEBM).expect(200);
    assert.equal(r.body.data.text, 'రేపు CSE పరీక్ష');
    assert.equal(r.body.data.language, 'te');
    await request(app).post('/api/ai/transcribe').set(bearer(u.admin)).set('Content-Type', 'audio/webm').send(Buffer.from('MZ not audio at all, really')).expect(415);
  });
});

describe('12. rate limiting and recovery', () => {
  it('per-user limit returns 429 RATE_LIMITED; other users are not affected', async () => {
    let limited = null;
    for (let i = 0; i < 25 && !limited; i += 1) {
      const r = await gen(u.staffRL);
      if (r.status === 429) limited = r;
    }
    assert.ok(limited, 'the 21st request in a minute is refused (limit 20)');
    assert.equal(limited.body.error.code, 'RATE_LIMITED');
    await gen(u.staff).expect(200);
  });
});
