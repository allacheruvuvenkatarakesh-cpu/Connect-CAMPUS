/**
 * Phase 9 — hardware discovery profile of a screen's controller, and gateway status/tests.
 * Only facts and their confidence are stored. Nothing here contacts a controller or scans a
 * network: values come from the device label, the LedArt Lite app, vendor documentation or IT.
 */
import { HARDWARE_COLOR_MODES, HARDWARE_FIELD_SOURCES, HARDWARE_FIELD_STATUS, HARDWARE_NETWORK_TYPES, HARDWARE_TEXT_FIELDS, INTEGRATION_METHODS } from '../config/constants.js';
import { Gateway, PublishingLog, Screen } from '../models/index.js';
import { ApiError } from '../utils/ApiError.js';
import { recordAudit } from './auditService.js';
import { testGatewayConnection, toGatewayDTO } from './gatewayService.js';
import { FIELD_LABELS, checkHardwareValue, hardwareReadiness } from './hardwarePolicy.js';

const OPTIONS = { networkType: HARDWARE_NETWORK_TYPES, colorMode: HARDWARE_COLOR_MODES, integrationMethod: INTEGRATION_METHODS, status: HARDWARE_FIELD_STATUS, source: HARDWARE_FIELD_SOURCES };

function profileOut(p = {}) {
  const fields = {};
  for (const f of HARDWARE_TEXT_FIELDS) {
    const x = p[f] || {};
    fields[f] = { value: x.value || '', status: x.value ? x.status || 'unknown' : 'unknown', source: x.source || '', note: x.note || '' };
  }
  return { fields, checklist: { ...(p.checklist || {}) }, notes: p.notes || '', updatedAt: p.updatedAt || null, updatedBy: p.updatedBy || null };
}

export async function getHardware(id) {
  const s = await Screen.findById(id).select('name code integrationMode isDemo dimensions controller capabilities gateway hardwareProfile').populate({ path: 'gateway', select: 'name isSimulated' }).populate({ path: 'hardwareProfile.updatedBy', select: 'name' }).lean();
  if (!s) throw ApiError.notFound('Screen not found');
  const profile = profileOut(s.hardwareProfile);
  return {
    screen: { _id: s._id, name: s.name, code: s.code, integrationMode: s.integrationMode, isDemo: s.isDemo, dimensions: s.dimensions, controller: s.controller, displayConfirmation: s.capabilities?.displayConfirmation === true, gateway: s.gateway },
    profile,
    readiness: hardwareReadiness(profile.fields),
    labels: FIELD_LABELS,
    options: OPTIONS,
  };
}

export async function updateHardware(user, id, body, req) {
  const screen = await Screen.findById(id);
  if (!screen) throw ApiError.notFound('Screen not found');
  const errors = [];
  const changed = [];
  for (const [field, input] of Object.entries(body.fields || {})) {
    if (!input) continue;
    const msg = checkHardwareValue(field, input.value);
    if (msg) errors.push({ field: `fields.${field}`, message: msg });
    if (input.status === 'verified' && !input.source) errors.push({ field: `fields.${field}`, message: 'Say where a verified value comes from (label, vendor documentation…)' });
    if (input.status !== 'unknown' && !input.value) errors.push({ field: `fields.${field}`, message: 'Enter the value or mark it unknown' });
  }
  if (errors.length) throw new ApiError(400, 'VALIDATION_ERROR', 'Check the hardware information', errors);
  for (const [field, input] of Object.entries(body.fields || {})) {
    if (!input) continue;
    const next = { value: input.value, status: input.value ? input.status : 'unknown', source: input.value ? input.source : '', note: input.note };
    const before = screen.hardwareProfile?.[field] || {};
    if (before.value !== next.value || before.status !== next.status || before.source !== next.source || (before.note || '') !== next.note) {
      screen.set(`hardwareProfile.${field}`, next);
      changed.push(field);
    }
  }
  if (body.checklist) for (const [k, v] of Object.entries(body.checklist)) screen.set(`hardwareProfile.checklist.${k}`, v);
  if (body.notes !== undefined) screen.set('hardwareProfile.notes', body.notes);
  screen.set('hardwareProfile.updatedBy', user.id);
  screen.set('hardwareProfile.updatedAt', new Date());
  await screen.save();
  const readiness = hardwareReadiness(screen.hardwareProfile);
  await recordAudit(req, {
    action: 'screen.hardware.update',
    entityType: 'Screen',
    entityId: screen._id,
    message: `Updated hardware information of "${screen.name}" (${readiness.readiness})`,
    metadata: { changed, readiness: readiness.readiness },
  });
  return getHardware(id);
}

// ------------------------------------------------------------------ gateways

export async function gatewayStatus(id) {
  const gw = await Gateway.findById(id).lean();
  if (!gw) throw ApiError.notFound('Gateway not found');
  const since = new Date(Date.now() - 24 * 3600e3);
  const [agg, last, screens] = await Promise.all([
    PublishingLog.aggregate([{ $match: { gateway: gw._id, createdAt: { $gte: since } } }, { $group: { _id: '$state', count: { $sum: 1 } } }]),
    PublishingLog.findOne({ gateway: gw._id }).sort({ updatedAt: -1 }).select('updatedAt state').lean(),
    Screen.find({ gateway: gw._id }).select('name code integrationMode controller.brand controller.model').lean(),
  ]);
  return {
    ...toGatewayDTO(gw),
    last24h: Object.fromEntries(agg.map((a) => [a._id, a.count])),
    lastCommunicationAt: [gw.lastHeartbeatAt, last?.updatedAt, gw.agentInfo?.reportedAt].filter(Boolean).sort((a, b) => b - a)[0] || null,
    screens,
  };
}

export async function testGateway(user, id, { screenIds = [] } = {}, req) {
  const gw = await Gateway.findById(id);
  if (!gw) throw ApiError.notFound('Gateway not found');
  if (!gw.isActive) throw new ApiError(409, 'GATEWAY_DISABLED', 'This gateway is disabled');
  const started = new Date();
  const result = gw.isSimulated
    ? { ok: true, code: 'OK', detail: 'In-process SIMULATED gateway (browser display pages only — no physical LED)', latencyMs: 0, adapters: [{ id: 'browser-simulator', label: 'Browser simulator', simulated: true }], screens: [], simulatedOnly: true }
    : await testGatewayConnection(gw._id, { screenIds });
  gw.lastTest = { at: started, ok: result.ok, code: result.code, detail: result.detail, latencyMs: result.latencyMs, simulatedOnly: result.simulatedOnly ?? null };
  await gw.save();
  await recordAudit(req, {
    action: 'gateway.test',
    entityType: 'Gateway',
    entityId: gw._id,
    outcome: result.ok ? 'success' : 'failure',
    message: `Tested gateway "${gw.name}": ${result.ok ? 'OK' : result.code}${result.simulatedOnly ? ' (simulated adapters only)' : ''}`,
    metadata: { code: result.code, latencyMs: result.latencyMs, simulatedOnly: result.simulatedOnly ?? null },
  });
  return { ...result, gateway: toGatewayDTO(gw) };
}
