import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  applyFieldMap,
  buildDraft,
  extractItems,
  hashData,
  isSafePath,
  isStillRelevant,
  parseErpDate,
  parseErpTime,
  safeErrorMessage,
  scheduledSlot,
  unknownMappedFields,
  validateItem,
} from '../src/services/erp/erpPolicy.js';
import { MOCK_PATHS, mockItems } from '../src/services/erp/mockErpData.js';
import { decryptSecret, encryptSecret, parseKey } from '../src/utils/secretBox.js';

// Phase 8 — pure ERP rules: parsing, mapping, validation (7), hashing (6), drafts (8), safety.

describe('dates and times from ERPs', () => {
  it('accepts common formats, day-first', () => {
    assert.equal(parseErpDate('2026-12-20'), '2026-12-20');
    assert.equal(parseErpDate('2026-12-20T09:30:00+05:30'), '2026-12-20');
    assert.equal(parseErpDate('20-12-2026'), '2026-12-20');
    assert.equal(parseErpDate('5/1/2027'), '2027-01-05');
    assert.equal(parseErpDate('20 Dec 2026'), '2026-12-20');
    assert.equal(parseErpDate('September 3, 2026'), '2026-09-03');
  });

  it('rejects impossible or ambiguous dates instead of guessing', () => {
    for (const bad of ['2026-02-30', '31-02-2027', '12/20/2026', 'tomorrow', '2026/12/20', '', null, 20261220]) assert.equal(parseErpDate(bad), null, String(bad));
  });

  it('times', () => {
    assert.equal(parseErpTime('9:30'), '09:30');
    assert.equal(parseErpTime('2 PM'), '14:00');
    assert.equal(parseErpTime('12:15 am'), '00:15');
    assert.equal(parseErpTime('10:00:00'), '10:00');
    assert.equal(parseErpTime('25:00'), null);
    assert.equal(parseErpTime('13 PM'), null);
  });
});

describe('response shape and field mapping', () => {
  it('finds the item list automatically or by path', () => {
    assert.deepEqual(extractItems([1, 2]).items, [1, 2]);
    assert.deepEqual(extractItems({ data: [1] }).items, [1]);
    assert.deepEqual(extractItems({ result: { records: [3] } }, 'result.records').items, [3]);
    assert.equal(extractItems({ data: { x: 1 } }).ok, false);
    assert.equal(extractItems({ a: [] }, 'b').ok, false);
  });

  it('maps ERP field names to ours (dot paths) and never walks prototypes', () => {
    const m = applyFieldMap({ exam_id: 'E1', course: { name: 'DBMS' }, exam_date: '2026-12-20' }, { externalId: 'exam_id', subject: 'course.name', date: 'exam_date' });
    assert.equal(m.externalId, 'E1');
    assert.equal(m.subject, 'DBMS');
    assert.equal(applyFieldMap({ a: 1 }, { subject: '__proto__.x' }).subject, undefined);
    // JSON.parse creates an OWN "__proto__" key: still never read
    assert.equal(applyFieldMap(JSON.parse('{"__proto__":{"x":"evil"}}'), { subject: '__proto__.x' }).subject, undefined);
    assert.deepEqual(unknownMappedFields('exam', { subject: 'x', salary: 'y' }), ['salary']);
  });
});

describe('7. invalid or incomplete ERP data', () => {
  it('validates and sanitises a good exam record (unknown fields dropped)', () => {
    const r = validateItem('exam', { externalId: 'EX-1', subject: '<b>Data</b> Structures', department: 'cse', date: '20/12/2026', startTime: '10 AM', endTime: '1 PM', password: 'x' });
    assert.equal(r.ok, true);
    assert.deepEqual(r.data, { externalId: 'EX-1', subject: 'Data Structures', department: 'CSE', date: '2026-12-20', startTime: '10:00', endTime: '13:00' });
  });

  it('reports every problem with the field name', () => {
    const r = validateItem('exam', { externalId: 'EX-2', date: '31-02-2027' });
    assert.equal(r.ok, false);
    assert.deepEqual(r.errors.map((e) => e.field).sort(), ['date', 'subject']);
    assert.equal(validateItem('exam', { subject: 'X Y', date: '2026-12-20' }).errors[0].field, 'externalId');
    assert.equal(validateItem('holiday', 'not an object').ok, false);
    assert.equal(validateItem('event', { externalId: 'E', title: 'Fest', date: '2026-12-20', startTime: '18:00', endTime: '09:00' }).errors[0].field, 'endTime');
    assert.equal(validateItem('calendar', { externalId: 'C', title: 'Term', startDate: '2026-12-20', endDate: '2026-12-01' }).errors[0].field, 'endDate');
    assert.equal(validateItem('placement', { externalId: 'P', company: 'ACME', driveDate: '2026-12-10', registrationDeadline: '2026-12-12' }).errors[0].field, 'registrationDeadline');
    assert.equal(validateItem('announcement', { externalId: 'N', title: 'Notice', body: 'Text' }).errors[0].field, 'audience');
    assert.equal(validateItem('exam', { externalId: 'bad id<>', subject: 'X Y', date: '2026-12-20' }).ok, false);
  });

  it('normalises audiences and department lists', () => {
    assert.equal(validateItem('announcement', { externalId: 'N1', title: 'Notice', body: 'Body text', audience: 'Faculty' }).data.audience, 'staff');
    assert.deepEqual(validateItem('placement', { externalId: 'P1', company: 'ACME', eligibleDepartments: 'cse; ece' }).data.eligibleDepartments, ['CSE', 'ECE']);
  });

  it('the mock data is valid except the deliberately broken items', () => {
    const invalid = [];
    for (const type of Object.keys(MOCK_PATHS)) for (const item of mockItems(type, new Date('2026-12-18T06:00:00Z'))) if (!validateItem(type, item).ok) invalid.push(item.externalId);
    assert.deepEqual(invalid.sort(), ['EXM-2026-ME-110', 'NTC-2026-120', 'PLC-2026-015']);
  });
});

describe('6. change detection', () => {
  it('hash ignores key order and changes with content', () => {
    assert.equal(hashData({ a: 1, b: [1, { c: 2, d: 3 }] }), hashData({ b: [1, { d: 3, c: 2 }], a: 1 }));
    assert.notEqual(hashData({ a: 1 }), hashData({ a: 2 }));
  });
});

describe('8. announcement drafts state only ERP facts', () => {
  it('exam: lists missing time and venue instead of inventing them', () => {
    const d = buildDraft('exam', { externalId: 'E', subject: 'Signals', department: 'ECE', date: '2026-12-21' });
    assert.equal(d.title, 'Examination: Signals');
    assert.doesNotMatch(d.description, /\d{1,2}:\d{2}|AM|PM|Room|Block/);
    assert.deepEqual(d.missing, ['Exam start time', 'Exam venue']);
    assert.equal(d.endAt, '2026-12-21T23:59');
    assert.equal(d.category, 'examination');
    assert.equal(d.audience, 'students');
    assert.deepEqual(d.departmentCodes, ['ECE']);
  });

  it('holiday, placement, event, notice', () => {
    assert.equal(buildDraft('holiday', { name: 'Pongal', date: '2027-01-13', endDate: '2027-01-15' }).displayText, 'Holiday: Pongal – 13 Jan 2027 to 15 Jan 2027');
    const p = buildDraft('placement', { company: 'ACME', role: 'GET', driveDate: '2026-12-28', registrationDeadline: '2026-12-24', eligibleDepartments: ['CSE'] });
    assert.match(p.description, /Register by 24 Dec 2026/);
    assert.equal(p.endAt, '2026-12-28T23:59');
    assert.deepEqual(p.departmentCodes, ['CSE']);
    assert.equal(buildDraft('event', { title: 'Tech Fest', date: '2027-01-02', startTime: '09:30', venue: 'Auditorium' }).displayText, 'Tech Fest – 2 Jan 2027 9:30 AM, Auditorium');
    const n = buildDraft('announcement', { title: 'Fees', body: 'Pay fees.', audience: 'students', department: 'CSE' });
    assert.equal(n.category, 'department_notices');
    assert.equal(n.endAt, null);
    assert.ok(n.missing.length);
  });

  it('mock data is labelled MOCK in the draft', () => {
    const d = buildDraft('holiday', { name: 'Pongal', date: '2027-01-13' }, { mock: true });
    assert.match(d.title, /^\[MOCK\]/);
    assert.match(d.description, /MOCK ERP/);
  });

  it('department records cannot become announcements; past records are not relevant', () => {
    assert.throws(() => buildDraft('department', { code: 'CSE', name: 'CS' }));
    assert.equal(isStillRelevant('exam', { date: '2026-12-01' }, '2026-12-18T10:00'), false);
    assert.equal(isStillRelevant('exam', { date: '2026-12-18', endTime: '12:00' }, '2026-12-18T10:00'), true);
  });
});

describe('safety helpers', () => {
  it('endpoint paths stay on the ERP server', () => {
    assert.ok(isSafePath('/api/v1/exams?term=2026-odd'));
    for (const bad of ['api/exams', '//evil.example/x', '/a/../b', 'https://x/y', '/a\\b', `/${'a'.repeat(300)}`]) assert.equal(isSafePath(bad), false, bad);
  });

  it('error messages lose query strings and secrets', () => {
    assert.equal(safeErrorMessage('GET https://erp.example/api?key=abc failed: token SECRET-123 rejected', ['SECRET-123']), 'GET https://erp.example/api failed: token [redacted] rejected');
  });

  it('scheduled slots are stable within an interval', () => {
    const a = scheduledSlot(new Date('2026-12-18T10:01:00Z'), 60);
    const b = scheduledSlot(new Date('2026-12-18T10:59:00Z'), 60);
    assert.equal(a.slot, b.slot);
    assert.notEqual(a.slot, scheduledSlot(new Date('2026-12-18T11:00:00Z'), 60).slot);
  });

  it('secrets are encrypted with an authenticated cipher', () => {
    const key = 'a'.repeat(64);
    const box = encryptSecret('erp-api-key-123', key);
    assert.ok(!JSON.stringify(box).includes('erp-api-key-123'));
    assert.equal(decryptSecret(box, key), 'erp-api-key-123');
    assert.throws(() => decryptSecret(box, 'b'.repeat(64)));
    assert.throws(() => decryptSecret({ ...box, data: Buffer.from('tampered').toString('base64') }, key));
    assert.equal(parseKey('short'), null);
    assert.throws(() => encryptSecret('x', ''));
  });
});
