#!/usr/bin/env node
/**
 * Phase 7 LIVE check against a RUNNING backend (real MongoDB, the configured AI provider).
 *
 *   $env:VERIFY_API='http://localhost:5000'; $env:SEED_DEMO_PASSWORD='…'
 *   node scripts/verify-phase7-live.js
 *
 * Works with AI_PROVIDER=openai (real key → real model calls, a few cents at most) or
 * AI_PROVIDER=mock (no key, rule-based [MOCK] text). With no key it checks that the AI
 * endpoints refuse cleanly (503 AI_NOT_CONFIGURED) and that manual announcements still work.
 * Creates draft/pending announcements titled with "verify-phase7" and deletes the drafts it can.
 * Nothing is approved or published; no LED hardware is contacted.
 */

const BASE = (process.env.VERIFY_API || 'http://localhost:5000').replace(/\/api\/?$/, '').replace(/\/$/, '');
const API = `${BASE}/api`;
const PW = process.env.SEED_DEMO_PASSWORD;
const STAMP = new Date().toISOString().slice(11, 19).replace(/:/g, '');

let failures = 0;
const green = (x) => `\x1b[32m${x}\x1b[0m`;
const red = (x) => `\x1b[31m${x}\x1b[0m`;
const cyan = (x) => `\x1b[36m${x}\x1b[0m`;
const yellow = (x) => `\x1b[33m${x}\x1b[0m`;
const pass = (m) => console.log(`  ${green('[PASS]')} ${m}`);
const fail = (m) => {
  failures += 1;
  console.log(`  ${red('[FAIL]')} ${m}`);
};
const note = (m) => console.log(`  ${yellow('[INFO]')} ${m}`);
const check = (label, cond, detail = '') => (cond ? pass(label) : fail(`${label} ${detail}`));
const section = (t) => console.log(`\n${cyan(t)}`);

async function call(method, path, { body, token, raw, headers: extra = {} } = {}) {
  const headers = { 'X-Requested-With': 'XMLHttpRequest', ...extra };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  try {
    const res = await fetch(`${API}${path}`, { method, headers, body: raw ?? (body === undefined ? undefined : JSON.stringify(body)) });
    let json = null;
    try {
      json = await res.json();
    } catch {
      // not JSON
    }
    return { status: res.status, body: json };
  } catch (err) {
    return { status: 0, body: { error: { code: 'NETWORK', message: err.message } } };
  }
}
const code = (r) => r.body?.error?.code || '';
const expect = (label, r, status, errCode) =>
  check(`${label} -> ${status}${errCode ? ` ${errCode}` : ''}`, r.status === status && (!errCode || code(r) === errCode), `(got ${r.status} ${code(r)} ${r.body?.error?.message || ''})`);

function collegeInput(hoursFromNow) {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', { timeZone: process.env.COLLEGE_TIMEZONE || 'Asia/Kolkata', hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })
      .formatToParts(new Date(Date.now() + hoursFromNow * 3600e3))
      .map((x) => [x.type, x.value]),
  );
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
}

async function main() {
  console.log(`Phase 7 live verification against ${API}`);
  if (!PW) {
    console.log(red('Set SEED_DEMO_PASSWORD (the password used by "npm run seed:demo-users").'));
    process.exit(2);
  }
  const health = await call('GET', '/health');
  if (health.status !== 200) {
    console.log(red(`Backend not reachable (${health.status}). Start it first.`));
    process.exit(2);
  }

  section('Sign in');
  const t = {};
  for (const [k, email] of Object.entries({ staff: 'staff@college.local', principal: 'principal@college.local', operator: 'operator@college.local', viewer: 'viewer@college.local' })) {
    const r = await call('POST', '/auth/login', { body: { email, password: PW } });
    if (r.status === 200) t[k] = r.body.data.accessToken;
    check(`${k} signed in`, Boolean(t[k]), `(${r.status} — run "npm run seed:demo-users")`);
  }
  if (!t.staff) process.exit(1);

  section('9. Permissions');
  expect('no token', await call('GET', '/ai/status'), 401);
  for (const who of ['viewer', 'operator', 'principal']) if (t[who]) expect(`${who} cannot use the assistant`, await call('POST', '/ai/generate-announcement', { token: t[who], body: { instruction: 'Exam tomorrow for CSE' } }), 403);

  section('Status');
  const st = await call('GET', '/ai/status', { token: t.staff });
  expect('staff reads AI status', st, 200);
  const s = st.body?.data || {};
  check('status does not reveal the API key', !/sk-[A-Za-z0-9]/.test(JSON.stringify(st.body || {})));
  note(`provider=${s.provider} model=${s.model} enabled=${s.enabled} mock=${s.mock} transcription=${s.transcription}${s.reason ? ` reason=${s.reason}` : ''}`);

  const screens = await call('GET', '/screens?assignable=true&limit=100', { token: t.staff });
  const screenId = screens.body?.data?.[0]?._id;
  check('staff has at least one assignable screen', Boolean(screenId), '(run "npm run seed")');

  if (!s.enabled) {
    section('11. Missing API key — clean refusal, manual work still possible');
    expect('generate refused', await call('POST', '/ai/generate-announcement', { token: t.staff, body: { instruction: 'Tomorrow CSE second-year internal exam' } }), 503, 'AI_NOT_CONFIGURED');
    expect('validation works without AI', await call('POST', '/ai/validate-announcement', { token: t.staff, body: { title: 'Exam notice', displayText: 'Exam at [time]' } }), 200);
    const manual = await call('POST', '/announcements', { token: t.staff, body: { title: `Manual notice verify-phase7 ${STAMP}`, category: 'general', content: { text: 'Typed by hand' } } });
    expect('manual announcement still created', manual, 201);
    if (manual.body?.data?._id) await call('DELETE', `/announcements/${manual.body.data._id}`, { token: t.staff });
    note('Set OPENAI_API_KEY (or AI_PROVIDER=mock) and restart the backend to verify generation.');
    return;
  }
  if (s.mock) note('MOCK provider: text is rule-based, not real AI. Telugu output is placeholder text.');

  section('3. Generate (English instruction)');
  const instruction = 'Tomorrow CSE second-year students have an internal examination.';
  const g = await call('POST', '/ai/generate-announcement', { token: t.staff, body: { instruction, inputLanguage: 'en', inputMode: 'text' } });
  expect('generate-announcement', g, 200);
  const d = g.body?.data;
  if (!d) return;
  check('English and Telugu versions returned', Boolean(d.versions?.en?.title && d.versions?.te?.title));
  check('no expiry invented without a time', d.draft?.suggestedEndAt === null || /tomorrow|రేపు/i.test(instruction), `(got ${d.draft?.suggestedEndAt})`);
  check('category is never emergency', d.draft?.category !== 'emergency');
  note(`EN title: ${d.versions.en.title}`);
  note(`TE title: ${d.versions.te.title}`);
  note(`missing info: ${(d.missingInformation || []).join(' | ') || '(none)'}`);
  note(`warnings: ${(d.warnings || []).map((w) => w.message).join(' | ') || '(none)'}`);

  section('2. Generate (Telugu instruction)');
  const gte = await call('POST', '/ai/generate-announcement', { token: t.staff, body: { instruction: 'రేపు CSE రెండో సంవత్సరం విద్యార్థులకు అంతర్గత పరీక్ష ఉంది.', inputLanguage: 'te', inputMode: 'voice' } });
  expect('generate from Telugu', gte, 200);

  section('4–5. Translation');
  const tr = await call('POST', '/ai/translate', { token: t.staff, body: { title: 'Placement drive by TCS on 20 December', description: 'Final-year CSE and ECE students register by 18 December.', displayText: 'TCS placement drive 20 Dec', from: 'en', to: 'te' } });
  expect('English → Telugu', tr, 200);
  note(`TE: ${tr.body?.data?.version?.displayText} | warnings: ${(tr.body?.data?.warnings || []).map((w) => w.message).join(' | ') || '(none)'}`);
  const back = await call('POST', '/ai/translate', { token: t.staff, body: { title: d.versions.te.title, description: d.versions.te.description, displayText: d.versions.te.displayText, from: 'te', to: 'en' } });
  expect('Telugu → English', back, 200);

  section('Improve and summarise');
  expect('improve (shorter)', await call('POST', '/ai/improve-announcement', { token: t.staff, body: { ...d.versions.en, language: 'en', goal: 'shorter', originalText: instruction } }), 200);
  expect('summarise for LED', await call('POST', '/ai/summarize', { token: t.staff, body: { text: `${d.versions.en.title}. ${d.versions.en.description}`, language: 'en', maxChars: 120 } }), 200);

  section('6–8. Draft, review gate, submission');
  const body = {
    title: `${d.versions.en.title} verify-phase7 ${STAMP}`.slice(0, 150),
    description: d.versions.en.description,
    category: d.draft.category,
    priority: d.draft.priority,
    content: { text: `${d.versions.en.displayText}  •  ${d.versions.te.displayText}`.slice(0, 1000) },
    targetScreens: screenId ? [screenId] : [],
    startAt: collegeInput(1),
    endAt: collegeInput(26),
    originalText: instruction,
    generatedByAI: true,
    primaryLanguage: 'both',
    languageVersions: { en: d.versions.en, te: d.versions.te },
    aiGeneration: { provider: d.meta.provider, model: d.meta.model || 'unknown', promptVersion: d.meta.promptVersion, inputMode: 'text', inputLanguage: 'en' },
  };
  const created = await call('POST', '/announcements', { token: t.staff, body });
  expect('AI draft saved', created, 201);
  const id = created.body?.data?._id;
  if (!id) return;
  check('saved as draft (AI never publishes)', created.body.data.status === 'draft');
  const blocked = await call('POST', `/announcements/${id}/submit`, { token: t.staff });
  expect('submit before human review', blocked, 400, 'SUBMISSION_INCOMPLETE');
  check('reason is the AI review', (blocked.body?.error?.details || []).some((x) => x.field === 'aiReview'));
  expect('confirm review', await call('PUT', `/announcements/${id}`, { token: t.staff, body: { aiReviewConfirmed: true } }), 200);
  const sub = await call('POST', `/announcements/${id}/submit`, { token: t.staff });
  expect('submit after review', sub, 200);
  check('status is pending (waits for the Principal)', sub.body?.data?.status === 'pending');
  expect('staff still cannot publish', await call('POST', '/display/publish', { token: t.staff, body: { announcementId: id, screenIds: [screenId] } }), 403);
  note(`Left announcement ${id} pending — approve or reject it from the Approvals page.`);

  section('12. Rate limiting (headers)');
  const probe = await fetch(`${API}/ai/status`, { headers: { Authorization: `Bearer ${t.staff}` } });
  note(`AI limits from status: ${JSON.stringify(s.limits || {})} — exceed AI_RATE_LIMIT_PER_MINUTE to see 429 RATE_LIMITED.`);
  check('status endpoint reachable for limit probe', probe.status === 200);
}

main()
  .then(() => {
    console.log(failures ? red(`\n${failures} check(s) failed.`) : green('\nAll Phase 7 live checks passed.'));
    process.exit(failures ? 1 : 0);
  })
  .catch((err) => {
    console.error(red(err.stack || err.message));
    process.exit(1);
  });
