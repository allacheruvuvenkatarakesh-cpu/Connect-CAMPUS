import crypto from 'node:crypto';
import { DELIVERY_STATE_VALUES } from '../config/constants.js';
import { env } from '../config/env.js';
import { Campus, Gateway, PublishingLog, Screen } from '../models/index.js';
import { emitToMonitors } from '../socket/index.js';
import { ApiError } from '../utils/ApiError.js';
import { recordAudit } from './auditService.js';
import { gatewayReportDecision } from './hardwarePolicy.js';
import { effectiveConnectionStatus } from './screenStatus.js';
import { heartbeatSchema } from '../validation/screenSchemas.js';

/**
 * GATEWAY SERVICE
 * A gateway is a small computer on the college LAN (e.g. Raspberry Pi) running the gateway agent
 * (Phase 8). It keeps an OUTBOUND Socket.IO connection to "/gateway", authenticated with its own
 * API key, so the college network never needs an inbound port.
 *
 * Protocol (defined by THIS platform — not a controller API):
 *   server → gateway  "gateway:publish"  { logId, attemptId, screen, content }  ack: { received: true } | { received: false, code, message }
 *   server → gateway  "gateway:clear"    { screenId, contentId }
 *   gateway → server  "gateway:delivery" { logId, state: accepted_by_controller | display_confirmed | failed, detail?, code? }
 *   gateway → server  "gateway:heartbeat" { screens?: [{ screenId, reachable, adapter?, simulated? }], agent?: {…} }
 *   server → gateway  "gateway:test"     { screenIds? }  ack: { ok, agentVersion, adapters[], screens[] }   (Phase 9)
 * Phase 9: publish acks and delivery reports carry { adapter, simulated }. A simulated adapter
 * marks the delivery as simulated, and only a real controller that can confirm display may
 * report "display_confirmed" (see hardwarePolicy.gatewayReportDecision).
 * The gateway's controller ADAPTERS translate content into a vendor's DOCUMENTED API/SDK/protocol.
 * Until such an adapter exists for a screen's controller, the gateway must answer
 * { received: false, code: "NO_ADAPTER" } — the platform never invents controller commands.
 */

let gatewayNs = null;
const live = new Map(); // gatewayId → Set<socketId>
let deliveryHandler = null; // set by ledService (avoids an import cycle)

export const gatewayRoom = (id) => `gateway:${String(id)}`;
const hash = (key) => crypto.createHash('sha256').update(String(key)).digest('hex');

export function onGatewayDelivery(handler) {
  deliveryHandler = handler;
}

// Phase 6: called when a gateway (re)connects, so failed deliveries on its screens are retried.
let connectHandler = null;
export function onGatewayConnected(handler) {
  connectHandler = handler;
}

export function isGatewayConnected(gatewayId) {
  return (live.get(String(gatewayId))?.size || 0) > 0;
}

/** Effective status: the in-process simulated gateway is always "online (simulated)". */
export function gatewayStatus(gw) {
  if (!gw) return 'none';
  if (gw.isSimulated) return 'online';
  if (isGatewayConnected(gw._id)) return 'online';
  return effectiveConnectionStatus(gw);
}

export function toGatewayDTO(gw) {
  return {
    _id: gw._id,
    name: gw.name,
    location: gw.location,
    type: gw.type,
    isSimulated: gw.isSimulated,
    isActive: gw.isActive,
    status: gatewayStatus(gw),
    connected: gw.isSimulated ? true : isGatewayConnected(gw._id),
    lastHeartbeatAt: gw.lastHeartbeatAt,
    connectedAt: gw.connectedAt,
    lastDisconnectAt: gw.lastDisconnectAt,
    apiKeyPrefix: gw.apiKeyPrefix,
    softwareVersion: gw.softwareVersion,
    supportedAdapters: gw.supportedAdapters || [],
    agent: gw.isSimulated ? null : agentSummary(gw),
    lastTest: gw.lastTest?.at ? gw.lastTest : null,
    note: gw.isSimulated
      ? 'In-process simulated gateway: delivers to browser display pages only.'
      : 'Physical gateway agent. Status is based on its own connection and heartbeats.',
  };
}

/** Phase 9: the agent's self-report, and whether every adapter it runs is simulated. */
function agentSummary(gw) {
  const a = gw.agentInfo || {};
  if (!a.reportedAt) return null;
  const adapters = a.adapters || [];
  return {
    agentVersion: a.agentVersion,
    platform: a.platform,
    queueDepth: a.queueDepth,
    outboxDepth: a.outboxDepth,
    adapters,
    screens: a.screens || [],
    lastError: a.lastError,
    reportedAt: a.reportedAt,
    simulatedOnly: adapters.length > 0 && adapters.every((x) => x.simulated),
  };
}

// ------------------------------------------------------------------ registry

function newKey() {
  return `gk_${crypto.randomBytes(32).toString('base64url')}`;
}

export async function listGateways() {
  const items = await Gateway.find({}).sort({ isSimulated: -1, name: 1 }).lean();
  return items.map(toGatewayDTO);
}

/** Register a physical gateway. The API key is returned ONCE; only its hash is stored. */
export async function registerGateway(user, body, req) {
  const campus = body.campus || (await Campus.findOne({ isActive: true }).sort({ createdAt: 1 }).select('_id').lean())?._id;
  if (!campus) throw ApiError.badRequest('Create a campus first');
  const apiKey = newKey();
  const gw = await Gateway.create({
    name: body.name,
    location: body.location || '',
    campus,
    type: body.type || 'raspberry_pi',
    isSimulated: false,
    apiKeyHash: hash(apiKey),
    apiKeyPrefix: apiKey.slice(0, 10),
    supportedAdapters: body.supportedAdapters || [],
    registeredBy: user.id,
  });
  await recordAudit(req, { action: 'gateway.register', entityType: 'Gateway', entityId: gw._id, message: `Registered gateway "${gw.name}"` });
  return { gateway: toGatewayDTO(gw), apiKey };
}

export async function rotateGatewayKey(user, id, req) {
  const gw = await Gateway.findById(id);
  if (!gw) throw ApiError.notFound('Gateway not found');
  if (gw.isSimulated) throw ApiError.badRequest('The simulated gateway has no key');
  const apiKey = newKey();
  gw.apiKeyHash = hash(apiKey);
  gw.apiKeyPrefix = apiKey.slice(0, 10);
  await gw.save();
  if (gatewayNs) gatewayNs.in(gatewayRoom(gw._id)).disconnectSockets(true); // old key sessions end
  await recordAudit(req, { action: 'gateway.rotate_key', entityType: 'Gateway', entityId: gw._id, message: `Rotated key for "${gw.name}"` });
  return { gateway: toGatewayDTO(gw), apiKey };
}

export async function updateGateway(user, id, body, req) {
  const gw = await Gateway.findById(id);
  if (!gw) throw ApiError.notFound('Gateway not found');
  for (const k of ['name', 'location', 'isActive', 'supportedAdapters']) if (body[k] !== undefined) gw[k] = body[k];
  await gw.save();
  if (body.isActive === false && gatewayNs) gatewayNs.in(gatewayRoom(gw._id)).disconnectSockets(true);
  await recordAudit(req, { action: 'gateway.update', entityType: 'Gateway', entityId: gw._id, message: `Updated gateway "${gw.name}"` });
  return toGatewayDTO(gw);
}

/** Verify a gateway's credentials. Returns the gateway or null (constant-time comparison). */
export async function verifyGatewayKey(gatewayId, apiKey) {
  if (!/^[a-f0-9]{24}$/i.test(String(gatewayId || '')) || typeof apiKey !== 'string' || apiKey.length > 200) return null;
  const gw = await Gateway.findById(gatewayId).select('+apiKeyHash');
  if (!gw || !gw.isActive || gw.isSimulated || !gw.apiKeyHash) return null;
  const a = Buffer.from(gw.apiKeyHash);
  const b = Buffer.from(hash(apiKey));
  return a.length === b.length && crypto.timingSafeEqual(a, b) ? gw : null;
}

/** Heartbeat from a gateway (HTTP or socket). Screens it reports as reachable get a heartbeat too. */
export async function recordHeartbeat(gw, { screens = [], softwareVersion, agent } = {}) {
  const now = new Date();
  const set = { lastHeartbeatAt: now, status: 'online', ...(softwareVersion ? { softwareVersion: String(softwareVersion).slice(0, 40) } : {}) };
  if (agent) {
    set.agentInfo = {
      agentVersion: agent.agentVersion || '',
      platform: agent.platform || '',
      queueDepth: agent.queueDepth || 0,
      outboxDepth: agent.outboxDepth || 0,
      adapters: agent.adapters || [],
      screens: screens.map((x) => ({ screenId: String(x.screenId), adapter: x.adapter || '', simulated: x.simulated === true, reachable: x.reachable ?? null, detail: x.detail || '' })),
      lastError: agent.lastError || '',
      reportedAt: now,
    };
  }
  await Gateway.updateOne({ _id: gw._id }, { $set: set });
  const reachable = screens.filter((s) => s && s.reachable === true && /^[a-f0-9]{24}$/i.test(String(s.screenId))).map((s) => s.screenId);
  if (reachable.length) {
    // Only screens that belong to THIS gateway can be vouched for by it.
    await Screen.updateMany({ _id: { $in: reachable }, gateway: gw._id, integrationMode: 'hardware' }, { $set: { lastHeartbeatAt: now } });
  }
  return { ok: true, at: now.toISOString() };
}

// ------------------------------------------------------------------ Socket.IO namespace

export function registerGatewayNamespace(io) {
  gatewayNs = io.of('/gateway');

  gatewayNs.use(async (socket, next) => {
    const { gatewayId, apiKey } = socket.handshake.auth || {};
    const gw = await verifyGatewayKey(gatewayId, apiKey).catch(() => null);
    if (!gw) {
      const err = new Error('Gateway authentication failed');
      err.data = { code: 'GATEWAY_AUTH_FAILED' };
      return next(err);
    }
    socket.data.gatewayId = String(gw._id);
    socket.data.gatewayName = gw.name;
    return next();
  });

  gatewayNs.on('connection', async (socket) => {
    const id = socket.data.gatewayId;
    socket.join(gatewayRoom(id));
    if (!live.has(id)) live.set(id, new Set());
    live.get(id).add(socket.id);
    const now = new Date();
    await Gateway.updateOne({ _id: id }, { $set: { status: 'online', connectedAt: now, lastHeartbeatAt: now } }).catch(() => {});
    emitToMonitors('gateway:status', { gatewayId: id, status: 'online', at: now.toISOString() });
    if (connectHandler) Promise.resolve(connectHandler(id, now)).catch((err) => console.error('[gateway] reconnect handler failed:', err.message));

    socket.on('gateway:heartbeat', async (payload = {}, ack) => {
      const parsed = heartbeatSchema.safeParse(payload);
      if (!parsed.success) {
        if (typeof ack === 'function') ack({ ok: false, code: 'INVALID_HEARTBEAT', message: parsed.error.issues[0]?.message || 'Invalid heartbeat' });
        return;
      }
      const gw = await Gateway.findById(id);
      const res = gw ? await recordHeartbeat(gw, parsed.data).catch(() => ({ ok: false })) : { ok: false };
      if (typeof ack === 'function') ack(res);
    });

    socket.on('gateway:delivery', async (payload = {}, ack) => {
      try {
        if (!DELIVERY_STATE_VALUES.includes(payload.state) || !/^[a-f0-9]{24}$/i.test(String(payload.logId))) {
          throw ApiError.badRequest('Invalid delivery update');
        }
        const log = await PublishingLog.findById(payload.logId);
        // A gateway may only report on deliveries that were sent THROUGH IT.
        if (!log || String(log.gateway) !== id) throw ApiError.notFound('Delivery not found for this gateway');
        const screen = await Screen.findById(log.screen).select('integrationMode capabilities').lean();
        const decision = gatewayReportDecision(
          { state: payload.state, simulated: payload.simulated === true, displayConfirmedByController: payload.displayConfirmedByController === true },
          { screenCanConfirm: screen?.capabilities?.displayConfirmation === true, screenIsSimulated: screen?.integrationMode === 'simulated' || log.isSimulated },
        );
        if (decision.markSimulated && !log.isSimulated) await markSimulated(log._id, payload.adapter);
        if (!decision.ok) {
          if (typeof ack === 'function') ack({ ok: false, code: decision.code, message: decision.message, state: log.state });
          return;
        }
        // A report can overtake the backend's own "gateway received" step: record that step first,
        // so the history always reads queued → gateway received → controller accepted.
        if (log.state === 'queued' && deliveryHandler) await deliveryHandler(log, 'gateway_received', 'Gateway received the job (implied by its delivery report)');
        const detail = `${String(payload.detail || '').slice(0, 280)}${decision.markSimulated ? ' (simulated controller)' : ''}`;
        const updated = deliveryHandler ? await deliveryHandler(log, payload.state, detail, payload.code) : null;
        if (typeof ack === 'function') ack({ ok: true, state: updated?.state ?? log.state });
      } catch (err) {
        if (typeof ack === 'function') ack({ ok: false, code: err.code || 'ERROR', message: err.message });
      }
    });

    socket.on('disconnect', async () => {
      const set = live.get(id);
      set?.delete(socket.id);
      if (!set || set.size === 0) {
        live.delete(id);
        const at = new Date();
        await Gateway.updateOne({ _id: id }, { $set: { status: 'offline', lastDisconnectAt: at } }).catch(() => {});
        // Screens behind this gateway are unreachable now.
        await Screen.updateMany({ gateway: id, integrationMode: 'hardware' }, { $set: { lastDisconnectAt: at } }).catch(() => {});
        // Deliveries that the gateway received but never confirmed: outcome now unknown.
        const stuck = await PublishingLog.find({ gateway: id, state: { $in: ['queued', 'gateway_received', 'accepted_by_controller'] } });
        for (const log of stuck) {
          if (deliveryHandler) await deliveryHandler(log, 'unknown', 'Gateway disconnected before confirming delivery').catch(() => {});
        }
        emitToMonitors('gateway:status', { gatewayId: id, status: 'offline', at: at.toISOString() });
      }
    });
  });

  return gatewayNs;
}

/**
 * Hand one delivery to the screen's gateway and wait for its acknowledgement.
 * Resolves { ok, code?, message? } — ok means the gateway RECEIVED it (not that the LED shows it).
 */
export function sendToGateway(gatewayId, payload, timeoutMs = env.gatewayAckTimeoutMs) {
  if (!gatewayNs || !isGatewayConnected(gatewayId)) {
    return Promise.resolve({ ok: false, code: 'GATEWAY_OFFLINE', message: 'The gateway is not connected' });
  }
  return new Promise((resolve) => {
    gatewayNs
      .to(gatewayRoom(gatewayId))
      .timeout(timeoutMs)
      .emit('gateway:publish', payload, (err, responses) => {
        const r = Array.isArray(responses) ? responses.find(Boolean) : null;
        if (r?.received === true) return resolve({ ok: true, duplicate: r.duplicate === true, simulated: r.simulated === true, adapter: /^[a-z0-9_-]{1,40}$/.test(String(r.adapter || '')) ? r.adapter : '' });
        if (r && r.received === false) return resolve({ ok: false, code: String(r.code || 'GATEWAY_REJECTED').slice(0, 60), message: String(r.message || 'Gateway rejected the content').slice(0, 300) });
        return resolve({ ok: false, code: err ? 'GATEWAY_TIMEOUT' : 'GATEWAY_NO_ACK', message: 'The gateway did not acknowledge in time', timedOut: true });
      });
  });
}

export function sendClearToGateway(gatewayId, payload) {
  if (gatewayNs && isGatewayConnected(gatewayId)) gatewayNs.to(gatewayRoom(gatewayId)).emit('gateway:clear', payload);
}

/** Phase 9: a delivery handled by a SIMULATED adapter is recorded as simulated (never the reverse). */
export async function markSimulated(logId, adapter) {
  const name = /^[a-z0-9_-]{1,40}$/.test(String(adapter || '')) ? `gateway:${adapter}` : 'gateway:simulated';
  const log = await PublishingLog.findById(logId).select('state isSimulated').lean();
  if (!log || log.isSimulated) return;
  await PublishingLog.updateOne(
    { _id: logId, isSimulated: false },
    { $set: { isSimulated: true, adapter: name }, $push: { stateHistory: { state: log.state, at: new Date(), detail: 'The gateway used a SIMULATED controller adapter — no physical LED was addressed' } } },
  );
}

/**
 * Phase 9: connection test — a round trip to the gateway agent, which also checks its controller
 * adapters (a simulated adapter reports itself as simulated). Never sends content to a controller.
 */
export function testGatewayConnection(gatewayId, { screenIds = [], timeoutMs = env.gatewayAckTimeoutMs } = {}) {
  if (!gatewayNs || !isGatewayConnected(gatewayId)) {
    return Promise.resolve({ ok: false, code: 'GATEWAY_OFFLINE', detail: 'The gateway agent is not connected', latencyMs: null });
  }
  const started = Date.now();
  return new Promise((resolve) => {
    gatewayNs
      .to(gatewayRoom(gatewayId))
      .timeout(timeoutMs)
      .emit('gateway:test', { screenIds }, (err, responses) => {
        const r = Array.isArray(responses) ? responses.find(Boolean) : null;
        const latencyMs = Date.now() - started;
        // Any answering agent counts (an extra, silent connection must not hide a healthy one).
        if (!r) return resolve({ ok: false, code: 'GATEWAY_TIMEOUT', detail: err ? 'The gateway did not answer the test in time' : 'The gateway gave no answer', latencyMs });
        const clean = (v, n) => String(v ?? '').replace(/[\u0000-\u001f]/g, ' ').slice(0, n);
        const adapters = (Array.isArray(r.adapters) ? r.adapters : []).slice(0, 20).map((a) => ({ id: clean(a.id, 40), label: clean(a.label, 100), simulated: a.simulated === true }));
        const screens = (Array.isArray(r.screens) ? r.screens : []).slice(0, 200).map((x) => ({
          screenId: clean(x.screenId, 24),
          adapter: clean(x.adapter, 40),
          simulated: x.simulated === true,
          reachable: typeof x.reachable === 'boolean' ? x.reachable : null,
          detail: clean(x.detail, 200),
        }));
        const simulatedOnly = adapters.length > 0 && adapters.every((a) => a.simulated);
        return resolve({ ok: r.ok === true, code: r.ok === true ? 'OK' : clean(r.code || 'AGENT_ERROR', 60), detail: clean(r.detail || (simulatedOnly ? 'Gateway answered; only SIMULATED controller adapters are active' : 'Gateway answered'), 300), latencyMs, agentVersion: clean(r.agentVersion, 40), adapters, screens, simulatedOnly });
      });
  });
}
