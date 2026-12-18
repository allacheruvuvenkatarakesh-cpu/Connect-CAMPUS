import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  AiError,
  cleanText,
  extractJson,
  hasTimeCue,
  missingInTranslation,
  normalizeGeneration,
  resolveDepartment,
  resolveSuggestedEnd,
  sniffAudio,
  teluguShare,
  translationWarnings,
  unsupportedFacts,
  validateDraft,
} from '../src/services/ai/aiPolicy.js';
import { basicSubmissionProblems } from '../src/services/announcementPolicy.js';

// Phase 7 — guards around the language model (pure; no network, no database).
const TZ = 'Asia/Kolkata';
const NOW = new Date('2027-01-04T04:30:00Z'); // Mon 4 Jan 2027, 10:00 IST
const DEPTS = [
  { _id: 'd1', code: 'CSE', name: 'Computer Science' },
  { _id: 'd2', code: 'ECE', name: 'Electronics' },
];
const INSTRUCTION = 'Tomorrow CSE second-year students have an internal examination.';
const good = (over = {}) => ({
  versions: {
    en: { title: 'Internal Examination for CSE II Year', description: 'CSE second-year students have an internal examination tomorrow, 5 January 2027.', displayText: 'CSE II year: internal exam tomorrow' },
    te: { title: 'CSE రెండో సంవత్సరం అంతర్గత పరీక్ష', description: 'CSE రెండో సంవత్సరం విద్యార్థులకు రేపు 5 January 2027 అంతర్గత పరీక్ష ఉంది.', displayText: 'CSE రెండో సంవత్సరం: రేపు అంతర్గత పరీక్ష' },
  },
  category: 'examination',
  departmentCode: 'CSE',
  audience: 'CSE second-year students',
  priority: 'high',
  suggestedEndAt: '2027-01-05T23:59',
  expiryReason: 'The examination is tomorrow',
  missingInformation: ['What time does the examination start?', 'Which room or hall?'],
  ...over,
});
const norm = (raw, instruction = INSTRUCTION) => normalizeGeneration(raw, { instruction, inputLanguage: 'en', departments: DEPTS, now: NOW, timeZone: TZ });

describe('3. text-based generation: the model output becomes a safe draft', () => {
  it('maps a good answer to a bilingual draft with the real department and a grounded expiry', () => {
    const r = norm(good());
    assert.equal(r.versions.en.title, 'Internal Examination for CSE II Year');
    assert.ok(r.versions.te.title.includes('పరీక్ష'));
    assert.equal(r.draft.category, 'examination');
    assert.equal(r.draft.priority, 'high');
    assert.equal(r.draft.departmentId, 'd1');
    assert.equal(r.draft.suggestedEndAt, '2027-01-05T23:59');
    assert.deepEqual(r.missingInformation, ['What time does the examination start?', 'Which room or hall?']);
    assert.equal(r.warnings.filter((w) => w.kind === 'unverified_fact').length, 0, 'the date derived from "tomorrow" is allowed');
  });

  it('never lets the model choose emergency, an unknown category or an unknown department', () => {
    const r = norm(good({ category: 'emergency', priority: 'emergency', departmentCode: 'MECH' }), 'Fire drill for all students.');
    assert.equal(r.draft.category, 'general');
    assert.equal(r.draft.priority, 'high');
    assert.equal(r.draft.departmentId, null);
    assert.ok(r.warnings.some((w) => w.kind === 'policy'));
  });

  it('finds the department in the user’s own words when the model leaves it out', () => {
    assert.equal(resolveDepartment(null, DEPTS, 'ECE lab closed today').code, 'ECE');
    assert.equal(resolveDepartment(null, DEPTS, 'library closed'), null);
  });

  it('strips HTML, markdown and control characters and enforces lengths', () => {
    const r = norm(good({ versions: { en: { title: `**Exam** <script>alert(1)</script>${'x'.repeat(300)}`, description: '# Heading\n<b>Bold</b>', displayText: 'ok' } } }));
    assert.ok(!r.versions.en.title.includes('<') && !r.versions.en.title.includes('**'));
    assert.ok(r.versions.en.title.length <= 150);
    assert.equal(r.versions.en.description, 'Heading\nBold');
    assert.equal(cleanText('a\u0000b​c', 10), 'abc');
  });
});

describe('do not invent facts', () => {
  it('flags times, dates, venues and numbers that are not in the user’s text', () => {
    const r = norm(good({ versions: { en: { title: 'Internal Examination', description: 'The exam is at 10:00 AM on 12 January in Room 204, Block B.', displayText: 'Exam 10 AM Room 204' } } }));
    const values = r.warnings.filter((w) => w.kind === 'unverified_fact').map((w) => w.value.toLowerCase());
    assert.ok(values.some((v) => v.includes('10:00')), 'invented time');
    assert.ok(values.some((v) => v.includes('12 january')), 'invented date');
    assert.ok(values.some((v) => v.includes('room 204')), 'invented venue');
  });

  it('does not flag facts the user gave', () => {
    assert.deepEqual(unsupportedFacts(['Exam at 10:30 am in Room 204 on 12/01/2027'], 'The exam is at 10:30 AM in Room 204 on 12/01/2027.'), []);
  });

  it('treats Telugu digits like Western digits', () => {
    assert.deepEqual(unsupportedFacts(['Room 204'], 'గది ౨౦౪'), []);
  });

  it('suggests an expiry ONLY when the text says when it happens', () => {
    assert.equal(hasTimeCue('Tomorrow CSE exam'), true);
    assert.equal(hasTimeCue('రేపు CSE పరీక్ష'), true, 'Telugu "tomorrow"');
    assert.equal(hasTimeCue('on 12 January'), true);
    assert.equal(hasTimeCue('CSE students have an exam'), false);
    const r = norm(good({ suggestedEndAt: '2027-01-05T23:59' }), 'CSE second-year students have an internal examination.');
    assert.equal(r.draft.suggestedEndAt, null);
    assert.ok(r.warnings.some((w) => w.kind === 'expiry'));
  });

  it('rejects past, invalid or far-away expiries', () => {
    const ctx = { instruction: 'tomorrow', now: NOW, timeZone: TZ };
    assert.equal(resolveSuggestedEnd('2026-12-01T10:00', ctx).endAt, null);
    assert.equal(resolveSuggestedEnd('2027-02-30T10:00', ctx).endAt, null);
    assert.equal(resolveSuggestedEnd('2029-01-01T10:00', ctx).endAt, null);
  });
});

describe('10. invalid AI responses', () => {
  it('reads JSON inside code fences or prose', () => {
    assert.deepEqual(extractJson('```json\n{"a":1}\n```'), { a: 1 });
    assert.deepEqual(extractJson('Here you go: {"a":2} hope it helps'), { a: 2 });
  });

  it('unreadable or wrongly shaped answers → AI_INVALID_RESPONSE (retryable)', () => {
    assert.throws(() => extractJson('sorry, I cannot'), (e) => e instanceof AiError && e.code === 'AI_INVALID_RESPONSE' && e.retryable);
    assert.throws(() => norm({ versions: 'nope' }), (e) => e.code === 'AI_INVALID_RESPONSE');
    assert.throws(() => norm({ versions: { te: { title: 'x' } } }), (e) => e.code === 'AI_INVALID_RESPONSE', 'the input language version is required');
  });
});

describe('4–5. translation fidelity', () => {
  const en = { title: 'CSE Exam', description: 'B.Tech CSE exam on 12/01/2027 at 10:30 in Room 204.', displayText: 'CSE exam 12/01/2027 10:30' };

  it('reports numbers, times and codes missing from a translation', () => {
    assert.deepEqual(missingInTranslation('CSE exam on 12/01/2027 at 10:30', 'CSE పరీక్ష 12/01/2027 న 10:30 కి'), []);
    const missing = missingInTranslation('B.Tech CSE exam at 10:30 in Room 204', 'పరీక్ష గది లో');
    for (const t of ['B.Tech', 'CSE', '10:30', '204']) assert.ok(missing.includes(t), t);
  });

  it('warns when the Telugu version is not in Telugu script, or the English one still has Telugu', () => {
    const te = { title: 'CSE Exam', description: 'B.Tech CSE exam on 12/01/2027 at 10:30 in Room 204.', displayText: 'same text' };
    assert.ok(translationWarnings(en, te, 'te').some((w) => w.kind === 'script'));
    assert.ok(teluguShare('CSE పరీక్ష రేపు') > 0.5);
    const back = { title: 'CSE పరీక్ష', description: 'B.Tech CSE exam on 12/01/2027 at 10:30 in Room 204.', displayText: 'CSE exam 12/01/2027 10:30' };
    assert.ok(translationWarnings(en, back, 'en').some((w) => w.kind === 'script'));
  });
});

describe('6. editing: deterministic validation before saving', () => {
  const base = { title: 'Internal Examination', description: 'Details', displayText: 'Exam tomorrow', endAt: '2027-01-05T23:59' };

  it('accepts a complete draft', () => {
    const r = validateDraft(base, { now: NOW, timeZone: TZ });
    assert.equal(r.ok, true);
  });

  it('blocks placeholders, emergencies, empty screen text and bad dates', () => {
    const r = validateDraft({ ...base, displayText: '', description: 'Exam at [time] in TBD', category: 'emergency', endAt: '2026-01-01T10:00' }, { now: NOW, timeZone: TZ });
    const fields = r.issues.filter((i) => i.severity === 'error').map((i) => i.field);
    for (const f of ['displayText', 'description', 'category', 'endAt']) assert.ok(fields.includes(f), f);
    assert.equal(r.ok, false);
  });

  it('warns about facts not in the original text and about translation gaps', () => {
    const r = validateDraft(
      { ...base, generatedByAI: true, originalText: 'CSE exam tomorrow', languageVersions: { en: { title: 'CSE Exam', description: 'At 10:30 in Room 204', displayText: 'CSE exam' }, te: { title: 'పరీక్ష', description: 'రేపు పరీక్ష', displayText: 'పరీక్ష' } } },
      { now: NOW, timeZone: TZ },
    );
    assert.ok(r.issues.some((i) => i.message.includes('10:30')));
    assert.ok(r.issues.some((i) => i.field === 'versions.te' && i.message.includes('CSE')));
  });
});

describe('8. approval workflow: AI text needs a human review before submission', () => {
  const ready = { content: { text: 'x' }, targetScreens: ['s'], startAt: new Date(NOW.getTime() + 3600e3), endAt: new Date(NOW.getTime() + 7200e3) };
  it('blocks an unreviewed AI announcement, allows it after review; hand-written ones are unaffected', () => {
    assert.deepEqual(basicSubmissionProblems(ready, NOW), []);
    assert.ok(basicSubmissionProblems({ ...ready, generatedByAI: true, aiGenerationMetadata: { humanVerifiedAt: null } }, NOW).some((p) => p.field === 'aiReview'));
    assert.deepEqual(basicSubmissionProblems({ ...ready, generatedByAI: true, aiGenerationMetadata: { humanVerifiedAt: NOW } }, NOW), []);
  });
});

describe('voice uploads', () => {
  it('detects audio containers from bytes, not from the declared type', () => {
    const pad = Buffer.alloc(16);
    assert.equal(sniffAudio(Buffer.concat([Buffer.from([0x1a, 0x45, 0xdf, 0xa3]), pad])).ext, 'webm');
    assert.equal(sniffAudio(Buffer.concat([Buffer.from('OggS'), pad])).ext, 'ogg');
    assert.equal(sniffAudio(Buffer.concat([Buffer.from('RIFF'), Buffer.alloc(4), Buffer.from('WAVE'), pad])).ext, 'wav');
    assert.equal(sniffAudio(Buffer.concat([Buffer.alloc(4), Buffer.from('ftypM4A '), pad])).ext, 'm4a');
    assert.equal(sniffAudio(Buffer.concat([Buffer.from('MZ'), pad])), null, 'an EXE is not audio');
  });
});
