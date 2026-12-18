import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { endpointRows, fieldMapToText, parseFieldMap, recordFields, recordTitle, runSummary, toConnectionBody } from './erpMeta.js';

// Phase 8 — ERP form and display helpers (no browser needed).
const restForm = (over = {}) => ({
  name: 'College ERP',
  mode: 'rest',
  vendor: '',
  baseUrl: 'https://erp.college.edu',
  testPath: '/api/health',
  authType: 'api_key_header',
  headerName: 'X-API-Key',
  username: '',
  credentialSource: 'stored',
  credentialEnv: '',
  secret: 'k3y',
  hasStoredSecret: false,
  endpoints: endpointRows([{ type: 'exam', path: '/api/exams', enabled: true, fieldMap: { subject: 'course.name' } }]),
  syncIntervalMinutes: 60,
  autoDraftTypes: [],
  translateToTelugu: false,
  isActive: true,
  mockScenario: 'normal',
  ...over,
});

describe('field mapping text', () => {
  it('round-trips and checks field names', () => {
    const { map, errors } = parseFieldMap('# comment\nsubject = course.name\ndate: exam_date\n', 'exam');
    assert.deepEqual(map, { subject: 'course.name', date: 'exam_date' });
    assert.deepEqual(errors, []);
    assert.equal(fieldMapToText(map), 'subject = course.name\ndate = exam_date');
    assert.match(parseFieldMap('salary = pay', 'exam').errors[0], /not a exam field/);
    assert.match(parseFieldMap('subject course', 'exam').errors[0], /use "ourField/);
  });
});

describe('connection form → API body', () => {
  it('REST with an entered secret', () => {
    const { body, errors } = toConnectionBody(restForm(), { isNew: true });
    assert.deepEqual(errors, {});
    assert.equal(body.auth.secret, 'k3y');
    assert.equal(body.endpoints.length, 1);
    assert.deepEqual(body.endpoints[0].fieldMap, { subject: 'course.name' });
  });

  it('REST with an environment variable; editing keeps a stored secret without re-entering', () => {
    assert.equal(toConnectionBody(restForm({ credentialSource: 'env', credentialEnv: 'ERP_CRED_MAIN', secret: '' }), { isNew: true }).body.auth.credentialEnv, 'ERP_CRED_MAIN');
    assert.ok(toConnectionBody(restForm({ credentialSource: 'env', credentialEnv: 'JWT_SECRET' }), { isNew: true }).errors.credentialEnv);
    const keep = toConnectionBody(restForm({ secret: '', hasStoredSecret: true }), { isNew: false });
    assert.deepEqual(keep.errors, {});
    assert.equal(keep.body.auth.secret, undefined);
    assert.ok(toConnectionBody(restForm({ secret: '' }), { isNew: true }).errors.secret);
  });

  it('rejects bad URLs, paths and empty endpoint lists', () => {
    assert.ok(toConnectionBody(restForm({ baseUrl: 'erp.college.edu' }), { isNew: true }).errors.baseUrl);
    assert.ok(toConnectionBody(restForm({ baseUrl: 'https://erp.college.edu/api?key=1' }), { isNew: true }).errors.baseUrl);
    const rows = endpointRows([{ type: 'exam', path: 'https://evil/x', enabled: true }]);
    assert.ok(toConnectionBody(restForm({ endpoints: rows }), { isNew: true }).errors['endpoints.0.path']);
    assert.ok(toConnectionBody(restForm({ endpoints: endpointRows([]) }), { isNew: true }).errors.endpoints);
  });

  it('mock connections send no URL or credentials', () => {
    const { body, errors } = toConnectionBody(restForm({ mode: 'mock' }), { isNew: true });
    assert.deepEqual(errors, {});
    assert.equal(body.baseUrl, undefined);
    assert.equal(body.auth, undefined);
    assert.equal(body.mockScenario, 'normal');
  });
});

describe('display helpers', () => {
  it('summaries and titles', () => {
    assert.equal(runSummary({ counts: { fetched: 5, created: 2, updated: 1, invalid: 2, duplicates: 1, drafts: 1 } }), '5 fetched · 2 new · 1 updated · 2 invalid · 1 duplicate · 1 draft');
    assert.equal(recordTitle({ type: 'placement', data: { company: 'ACME' } }), 'ACME');
    assert.equal(recordTitle({ externalId: 'X1', data: {} }), 'X1');
    assert.deepEqual(recordFields('placement', { company: 'ACME', eligibleDepartments: ['CSE', 'ECE'], role: '' }), [['company', 'ACME'], ['eligibleDepartments', 'CSE, ECE']]);
  });
});
