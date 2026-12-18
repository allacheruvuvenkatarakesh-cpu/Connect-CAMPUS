// Pure unit tests for Phase 3 helpers — no database or HTTP.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { parseDateInput, toZonedInputValue } from '../src/utils/datetime.js';
import { escapeRegex, sanitizeLine, sanitizeText, stripMongoOperators } from '../src/utils/sanitize.js';

describe('parseDateInput (college timezone)', () => {
  it('interprets wall-clock input in Asia/Kolkata', () => {
    assert.equal(parseDateInput('2026-12-10T09:00', 'Asia/Kolkata').toISOString(), '2026-12-10T03:30:00.000Z');
    assert.equal(parseDateInput('2026-12-10 23:45:30', 'Asia/Kolkata').toISOString(), '2026-12-10T18:15:30.000Z');
  });

  it('respects explicit offsets', () => {
    assert.equal(parseDateInput('2026-12-10T03:30:00Z', 'Asia/Kolkata').toISOString(), '2026-12-10T03:30:00.000Z');
    assert.equal(parseDateInput('2026-12-10T09:00:00+05:30', 'America/New_York').toISOString(), '2026-12-10T03:30:00.000Z');
  });

  it('handles daylight-saving zones and rejects impossible times', () => {
    assert.equal(parseDateInput('2026-07-01T12:00', 'America/New_York').toISOString(), '2026-07-01T16:00:00.000Z');
    assert.equal(parseDateInput('2026-03-08T02:30', 'America/New_York'), null); // skipped by DST
    assert.equal(parseDateInput('2026-02-31T10:00', 'Asia/Kolkata'), null);
    assert.equal(parseDateInput('tomorrow', 'Asia/Kolkata'), null);
  });

  it('formats back for datetime-local inputs', () => {
    assert.equal(toZonedInputValue(new Date('2026-12-10T03:30:00Z'), 'Asia/Kolkata'), '2026-12-10T09:00');
  });
});

describe('sanitisation', () => {
  it('strips HTML tags and control characters', () => {
    assert.equal(sanitizeLine('<b>Exam</b>\n  schedule <script>alert(1)</script>'), 'Exam schedule alert(1)');
    assert.equal(sanitizeText('line1\r\nline2\u0007\n\n\n\nline3'), 'line1\nline2\n\nline3');
    assert.equal(sanitizeText('zero​width'), 'zerowidth');
  });

  it('keeps ordinary punctuation such as < and > in maths', () => {
    assert.equal(sanitizeLine('Marks 5 < 10 and 10 > 5'), 'Marks 5 < 10 and 10 > 5');
  });

  it('removes MongoDB operators and dotted keys', () => {
    assert.deepEqual(stripMongoOperators({ a: { $gt: 1 }, 'b.c': 2, d: [{ $where: 'x', e: 1 }] }), { a: {}, d: [{ e: 1 }] });
  });

  it('escapes regex special characters', () => {
    assert.ok(new RegExp(escapeRegex('C++ (lab)')).test('C++ (lab) notice'));
  });
});
