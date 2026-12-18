import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { HW_GROUPS, formToBody, jobBadge, lastCommunication, newRequestId, profileToForm } from './ledMeta.js';

// Phase 9 — LED operator helpers (no browser needed).
describe('job status labels', () => {
  it('simulated deliveries always say so', () => {
    assert.equal(jobBadge({ state: 'accepted_by_controller', isSimulated: true }), 'Controller accepted (simulated)');
    assert.equal(jobBadge({ state: 'display_confirmed', isSimulated: false }), 'Display confirmed');
  });
});

describe('hardware discovery form', () => {
  it('round-trips the profile; empty values are unknown', () => {
    const form = profileToForm({ fields: { model: { value: 'HD-W62', status: 'verified', source: 'controller_label' } }, checklist: { vendorContacted: true } });
    assert.equal(form.fields.model.status, 'verified');
    assert.equal(form.fields.ipAddress.status, 'unknown');
    assert.equal(form.checklist.vendorContacted, true);
    assert.equal(Object.keys(form.fields).length, HW_GROUPS.flatMap((g) => g.fields).length);
    const { body, errors } = formToBody(form);
    assert.deepEqual(errors, {});
    assert.deepEqual(body.fields.model, { value: 'HD-W62', status: 'verified', source: 'controller_label', note: '' });
    assert.equal(body.fields.port.status, 'unknown');
  });

  it('checks values and requires a source for verified facts', () => {
    const form = profileToForm({});
    form.fields.ipAddress = { value: 'printer', status: 'reported', source: '', note: '' };
    form.fields.port = { value: '99999', status: 'reported', source: '', note: '' };
    form.fields.manufacturer = { value: 'Huidu', status: 'verified', source: '', note: '' };
    form.fields.documentationUrl = { value: 'javascript:alert(1)', status: 'reported', source: 'supplier', note: '' };
    form.fields.model = { value: 'X', status: 'unknown', source: '', note: '' };
    const { errors } = formToBody(form);
    assert.deepEqual(Object.keys(errors).sort(), ['documentationUrl', 'ipAddress', 'manufacturer', 'model', 'port']);
  });
});

describe('misc', () => {
  it('request ids are valid for the API', () => {
    assert.match(newRequestId(), /^[A-Za-z0-9_-]{8,64}$/);
    assert.notEqual(newRequestId(() => 0.1), newRequestId(() => 0.2));
  });

  it('last communication is the newest of heartbeat, agent report and test', () => {
    assert.equal(lastCommunication({ lastHeartbeatAt: '2026-12-18T10:00:00Z', agent: { reportedAt: '2026-12-18T10:05:00Z' } }), '2026-12-18T10:05:00.000Z');
    assert.equal(lastCommunication({}), null);
  });
});
