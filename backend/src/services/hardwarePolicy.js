/**
 * Phase 9 — PURE rules for hardware discovery and gateway reports (unit-tested, no DB).
 *
 *  - hardwareReadiness(): how far the controller has been identified, what is still missing, and
 *    whether a REAL controller adapter may be developed (only with a documented integration method).
 *  - checkHardwareValue(): validation of one discovered fact (IP, port, URL, resolution, enums).
 *  - gatewayReportDecision(): what a gateway's delivery report is allowed to change. A simulated
 *    adapter's report marks the delivery as simulated; DISPLAY_CONFIRMED is accepted only from a
 *    real controller whose screen is configured as able to confirm display.
 */
import net from 'node:net';
import {
  DELIVERY_STATES as D,
  DOCUMENTED_INTEGRATION_METHODS,
  HARDWARE_COLOR_MODES,
  HARDWARE_NETWORK_TYPES,
  HARDWARE_TEXT_FIELDS,
  INTEGRATION_METHODS,
} from '../config/constants.js';

export const FIELD_LABELS = {
  manufacturer: 'Controller manufacturer',
  model: 'Controller model',
  controllerId: 'Controller ID / serial (as shown in the app or label)',
  ipAddress: 'Controller IP address',
  port: 'Controller port',
  networkType: 'Network connection type',
  firmwareVersion: 'Firmware version',
  protocol: 'Communication protocol',
  integrationMethod: 'Documented integration method',
  sdkOrApiName: 'SDK / API name and version',
  documentationUrl: 'Documentation link',
  resolutionWidth: 'Resolution width (pixels)',
  resolutionHeight: 'Resolution height (pixels)',
  colorMode: 'Colour mode',
  managingApp: 'Managing app',
  managingAppVersion: 'Managing app version',
};

/** Facts needed before a REAL adapter can be written. */
export const REQUIRED_FOR_ADAPTER = ['manufacturer', 'model', 'integrationMethod', 'sdkOrApiName', 'documentationUrl', 'networkType', 'resolutionWidth', 'resolutionHeight'];

const ENUMS = { networkType: HARDWARE_NETWORK_TYPES, colorMode: HARDWARE_COLOR_MODES, integrationMethod: INTEGRATION_METHODS };

/** Validate one value. Returns an error message or null. Empty values are always allowed (= unknown). */
export function checkHardwareValue(field, value) {
  if (!HARDWARE_TEXT_FIELDS.includes(field)) return 'Unknown field';
  const v = String(value ?? '').trim();
  if (!v) return null;
  if (ENUMS[field] && !ENUMS[field].includes(v)) return `Must be one of: ${ENUMS[field].join(', ')}`;
  if (field === 'ipAddress') {
    if (!net.isIP(v)) return 'Not a valid IPv4/IPv6 address';
    if (v === '0.0.0.0' || v.startsWith('169.254.') || v.startsWith('127.')) return 'This is not a usable controller address';
  }
  if (field === 'port' && !(/^\d{1,5}$/.test(v) && Number(v) >= 1 && Number(v) <= 65535)) return 'Port must be 1–65535';
  if ((field === 'resolutionWidth' || field === 'resolutionHeight') && !(/^\d{1,5}$/.test(v) && Number(v) >= 8 && Number(v) <= 16384)) return 'Pixels must be a whole number from 8 to 16384';
  if (field === 'documentationUrl') {
    try {
      const u = new URL(v);
      if (!['https:', 'http:'].includes(u.protocol)) return 'Use an http(s) link';
    } catch {
      return 'Not a valid link';
    }
  }
  return null;
}

const known = (f) => Boolean(f?.value && f.status !== 'unknown' && f.value !== 'unknown');
const verified = (f) => known(f) && f.status === 'verified';

/**
 * @returns {{ readiness, adapterAllowed, missing: string[], unverified: string[], knownCount, total, warnings: string[] }}
 */
export function hardwareReadiness(profile = {}) {
  const fields = HARDWARE_TEXT_FIELDS;
  const knownFields = fields.filter((f) => known(profile[f]));
  const missing = REQUIRED_FOR_ADAPTER.filter((f) => !known(profile[f])).map((f) => FIELD_LABELS[f]);
  const unverified = REQUIRED_FOR_ADAPTER.filter((f) => known(profile[f]) && !verified(profile[f])).map((f) => FIELD_LABELS[f]);
  const method = known(profile.integrationMethod) ? profile.integrationMethod.value : 'unknown';
  const documented = DOCUMENTED_INTEGRATION_METHODS.includes(method);
  const warnings = [];
  if (['usb_file_only', 'mobile_app_only', 'none_available'].includes(method)) {
    warnings.push('With this integration method CampusConnect cannot send content automatically: the controller has no documented interface for other software.');
  }
  if (profile.managingApp?.value && !documented) {
    warnings.push('A phone app working with the board does not mean its protocol is documented for other software. Ask the manufacturer for an SDK or API document.');
  }
  let readiness;
  if (knownFields.length === 0) readiness = 'not_started';
  else if (!known(profile.manufacturer) || !known(profile.model)) readiness = 'partially_identified';
  else if (!documented) readiness = 'identified_no_documented_method';
  else readiness = missing.length || unverified.length ? 'partially_identified' : 'ready_for_adapter';
  return {
    readiness,
    adapterAllowed: readiness === 'ready_for_adapter',
    missing,
    unverified,
    knownCount: knownFields.length,
    total: fields.length,
    warnings,
  };
}

// ------------------------------------------------------------------ gateway reports

const REPORTABLE = [D.ACCEPTED_BY_CONTROLLER, D.DISPLAY_CONFIRMED, D.FAILED, D.UNKNOWN];

/**
 * Decide what a gateway delivery report may do.
 * @param report {{ state, simulated?: boolean, displayConfirmedByController?: boolean }}
 * @param ctx {{ screenCanConfirm: boolean, screenIsSimulated: boolean }}
 * @returns {{ ok: boolean, code?: string, message?: string, markSimulated: boolean }}
 */
export function gatewayReportDecision(report, ctx) {
  const simulated = report.simulated === true || ctx.screenIsSimulated === true;
  if (!REPORTABLE.includes(report.state)) return { ok: false, code: 'STATE_NOT_REPORTABLE', message: `A gateway cannot report "${report.state}"`, markSimulated: false };
  if (report.state === D.DISPLAY_CONFIRMED) {
    if (simulated) return { ok: false, code: 'SIMULATED_CANNOT_CONFIRM', message: 'A simulated controller cannot confirm that a physical display shows the content', markSimulated: true };
    if (!ctx.screenCanConfirm) return { ok: false, code: 'CONFIRMATION_NOT_SUPPORTED', message: 'This screen is not configured with a controller that can confirm display', markSimulated: false };
    if (report.displayConfirmedByController !== true) return { ok: false, code: 'CONFIRMATION_NOT_EVIDENCED', message: 'Display confirmation must come from the controller itself', markSimulated: false };
  }
  return { ok: true, markSimulated: simulated };
}
