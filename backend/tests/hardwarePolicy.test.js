import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { DELIVERY_STATES as D } from '../src/config/constants.js';
import { canAdvanceDelivery, deliveryLabel } from '../src/services/displayPolicy.js';
import { checkHardwareValue, gatewayReportDecision, hardwareReadiness } from '../src/services/hardwarePolicy.js';

// Phase 9 — hardware discovery readiness, field validation and gateway report rules.
const f = (value, status = 'verified', source = 'vendor_documentation') => ({ value, status, source });

describe('hardware discovery readiness', () => {
  it('nothing known → not started; unknown values do not count', () => {
    assert.equal(hardwareReadiness({}).readiness, 'not_started');
    assert.equal(hardwareReadiness({ model: { value: '', status: 'unknown' } }).readiness, 'not_started');
  });

  it('only the app name known → partially identified, with a warning that an app is not an API', () => {
    const r = hardwareReadiness({ managingApp: f('LedArt Lite', 'reported', 'ledart_lite_app') });
    assert.equal(r.readiness, 'partially_identified');
    assert.match(r.warnings.join(), /phone app.*not mean its protocol is documented/);
    assert.equal(r.adapterAllowed, false);
  });

  it('manufacturer and model known but no documented method → no adapter', () => {
    const r = hardwareReadiness({ manufacturer: f('Huidu', 'reported', 'ledart_lite_app'), model: f('HD-W62', 'verified', 'controller_label'), integrationMethod: f('mobile_app_only', 'reported', 'supplier') });
    assert.equal(r.readiness, 'identified_no_documented_method');
    assert.equal(r.adapterAllowed, false);
    assert.match(r.warnings.join(), /cannot send content automatically/);
  });

  it('a documented method with everything verified → ready for adapter development', () => {
    const p = {
      manufacturer: f('ExampleCorp'),
      model: f('X-100', 'verified', 'controller_label'),
      integrationMethod: f('documented_network_api'),
      sdkOrApiName: f('X-100 LAN API v2'),
      documentationUrl: f('https://vendor.example/x100-api.pdf'),
      networkType: f('lan_cable', 'verified', 'it_department'),
      resolutionWidth: f('96', 'verified', 'ledart_lite_app'),
      resolutionHeight: f('16', 'verified', 'ledart_lite_app'),
    };
    assert.equal(hardwareReadiness(p).readiness, 'ready_for_adapter');
    assert.equal(hardwareReadiness(p).adapterAllowed, true);
    const reportedOnly = { ...p, documentationUrl: f('https://vendor.example/x100-api.pdf', 'reported', 'supplier') };
    assert.equal(hardwareReadiness(reportedOnly).readiness, 'partially_identified');
    assert.deepEqual(hardwareReadiness(reportedOnly).unverified, ['Documentation link']);
  });

  it('lists exactly what is missing', () => {
    const r = hardwareReadiness({ manufacturer: f('Huidu', 'reported', 'ledart_lite_app') });
    assert.ok(r.missing.includes('Controller model') && r.missing.includes('Documented integration method'));
    assert.ok(!r.missing.includes('Controller manufacturer'));
  });
});

describe('hardware field validation', () => {
  it('IP, port, pixels, links and enums', () => {
    assert.equal(checkHardwareValue('ipAddress', '192.168.1.50'), null);
    assert.equal(checkHardwareValue('ipAddress', ''), null, 'empty = unknown, allowed');
    assert.match(checkHardwareValue('ipAddress', '192.168.1.300'), /valid/);
    assert.match(checkHardwareValue('ipAddress', '169.254.1.1'), /not a usable/);
    assert.equal(checkHardwareValue('port', '5005'), null);
    assert.match(checkHardwareValue('port', '70000'), /1–65535/);
    assert.match(checkHardwareValue('resolutionWidth', '4'), /8 to 16384/);
    assert.match(checkHardwareValue('documentationUrl', 'javascript:alert(1)'), /http/);
    assert.equal(checkHardwareValue('networkType', 'controller_wifi_hotspot'), null);
    assert.match(checkHardwareValue('colorMode', 'rainbow'), /one of/);
    assert.equal(checkHardwareValue('password', 'x'), 'Unknown field', 'no field for controller passwords');
  });
});

describe('gateway delivery reports', () => {
  const real = { screenCanConfirm: true, screenIsSimulated: false };
  it('a simulated adapter marks the delivery simulated and can never confirm display', () => {
    assert.deepEqual(gatewayReportDecision({ state: D.ACCEPTED_BY_CONTROLLER, simulated: true }, real), { ok: true, markSimulated: true });
    assert.equal(gatewayReportDecision({ state: D.DISPLAY_CONFIRMED, simulated: true, displayConfirmedByController: true }, real).code, 'SIMULATED_CANNOT_CONFIRM');
  });

  it('display confirmed only from a screen configured to confirm, with controller evidence', () => {
    assert.equal(gatewayReportDecision({ state: D.DISPLAY_CONFIRMED, displayConfirmedByController: true }, { ...real, screenCanConfirm: false }).code, 'CONFIRMATION_NOT_SUPPORTED');
    assert.equal(gatewayReportDecision({ state: D.DISPLAY_CONFIRMED }, real).code, 'CONFIRMATION_NOT_EVIDENCED');
    assert.deepEqual(gatewayReportDecision({ state: D.DISPLAY_CONFIRMED, displayConfirmedByController: true }, real), { ok: true, markSimulated: false });
  });

  it('a gateway cannot report queued / gateway_received; failures and unknown are allowed', () => {
    assert.equal(gatewayReportDecision({ state: D.QUEUED }, real).ok, false);
    assert.equal(gatewayReportDecision({ state: D.GATEWAY_RECEIVED }, real).ok, false);
    assert.equal(gatewayReportDecision({ state: D.FAILED }, real).ok, true);
    assert.equal(gatewayReportDecision({ state: D.UNKNOWN }, real).ok, true);
  });

  it('states move forward only, and simulated deliveries are labelled', () => {
    assert.equal(canAdvanceDelivery(D.ACCEPTED_BY_CONTROLLER, D.GATEWAY_RECEIVED), false);
    assert.equal(canAdvanceDelivery(D.DISPLAY_CONFIRMED, D.FAILED), false);
    assert.equal(deliveryLabel(D.ACCEPTED_BY_CONTROLLER, true), 'Controller accepted (simulated)');
  });
});
