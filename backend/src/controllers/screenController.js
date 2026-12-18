import { env } from '../config/env.js';
import { PERMISSIONS, hasPermission } from '../config/permissions.js';
import { Campus, Department, DisplayContent, Gateway, PublishingLog, Screen } from '../models/index.js';
import { recordAudit } from '../services/auditService.js';
import { buildPlaylist } from '../services/displayPolicy.js';
import { clearDisplayKey, issueDisplayKey, receiverCount, refreshScreens, toDisplayItem } from '../services/displayService.js';
import { gatewayStatus, listGateways, toGatewayDTO } from '../services/gatewayService.js';
import { deliveryDTO, listDeliveries } from '../services/ledService.js';
import { effectiveConnectionStatus, statusNote, toScreenDTO } from '../services/screenStatus.js';
import { ApiError } from '../utils/ApiError.js';
import { created, ok, paginationMeta, parsePagination } from '../utils/apiResponse.js';
import { escapeRegex } from '../utils/sanitize.js';
import { assertObjectId } from '../utils/validators.js';

const POPULATE = [
  { path: 'campus', select: 'name code timezone' },
  { path: 'departments', select: 'name code' },
  { path: 'gateway', select: 'name status lastHeartbeatAt lastDisconnectAt connectedAt isSimulated isActive type apiKeyPrefix softwareVersion supportedAdapters location' },
];

/** Screen + live information (status, current content, receivers, gateway). */
function enrich(screen, contentsByScreen, now) {
  const dto = toScreenDTO(screen, now);
  const items = contentsByScreen.get(String(screen._id)) || [];
  const { nowPlaying, upcoming, emergencyOverride } = buildPlaylist(items, now);
  return {
    ...dto,
    displayUrl: `/display/${screen.slug}`,
    hasDisplayKey: Boolean(screen.displayKeyPrefix),
    liveReceivers: screen.integrationMode === 'simulated' ? receiverCount(screen._id) : null,
    gateway: screen.gateway ? toGatewayDTO(screen.gateway) : null,
    gatewayStatus: screen.gateway ? gatewayStatus(screen.gateway) : 'none',
    currentContent: nowPlaying[0] ? { id: String(nowPlaying[0]._id), title: nowPlaying[0].snapshot.title, contentType: nowPlaying[0].snapshot.contentType, isEmergency: nowPlaying[0].snapshot.isEmergency } : null,
    nowPlayingCount: nowPlaying.length,
    upcomingCount: upcoming.length,
    emergencyOverride,
  };
}

async function activeContentMap(screenIds) {
  const items = await DisplayContent.find({ screen: { $in: screenIds }, status: 'active' }).lean();
  const map = new Map();
  for (const c of items) {
    const k = String(c.screen);
    if (!map.has(k)) map.set(k, []);
    map.get(k).push(c);
  }
  return map;
}

// GET /api/screens
export async function listScreens(req, res) {
  const q = req.validatedQuery;
  const pg = parsePagination(q);
  const filter = { isActive: true };
  if (q.campus) filter.campus = q.campus;
  if (q.department) filter.departments = q.department;
  if (q.assignable === 'true' && !hasPermission(req.user.role, PERMISSIONS.SCREENS_TARGET_ANY)) {
    filter.departments = req.user.department ? req.user.department : { $in: [] };
  }
  if (q.integrationMode) filter.integrationMode = q.integrationMode;
  if (q.screenType) filter.screenType = q.screenType;
  if (q.displayStatus) filter.displayStatus = q.displayStatus;
  if (q.search) {
    const rx = new RegExp(escapeRegex(q.search), 'i');
    filter.$or = [{ name: rx }, { building: rx }, { code: rx }, { location: rx }, { slug: rx }];
  }

  const now = new Date();
  if (q.status) {
    // Same rules as screenStatus.effectiveConnectionStatus, expressed as a query.
    const cutoff = new Date(now.getTime() - env.screenHeartbeatTimeoutSeconds * 1000);
    const disconnectedAfterHeartbeat = { $gte: [{ $ifNull: ['$lastDisconnectAt', new Date(0)] }, '$lastHeartbeatAt'] };
    if (q.status === 'unknown') filter.lastHeartbeatAt = null;
    if (q.status === 'online') {
      filter.lastHeartbeatAt = { $gte: cutoff };
      filter.$expr = { $not: [disconnectedAfterHeartbeat] };
    }
    if (q.status === 'offline') {
      filter.lastHeartbeatAt = { $ne: null };
      filter.$expr = { $or: [{ $lt: ['$lastHeartbeatAt', cutoff] }, disconnectedAfterHeartbeat] };
    }
  }

  const [items, total] = await Promise.all([
    Screen.find(filter).populate(POPULATE).sort({ name: 1 }).skip(pg.skip).limit(pg.limit),
    Screen.countDocuments(filter),
  ]);
  const contents = await activeContentMap(items.map((s) => s._id));
  return ok(res, items.map((s) => enrich(s, contents, now)), paginationMeta(pg, total));
}

// GET /api/screens/:id
export async function getScreen(req, res) {
  assertObjectId(req.params.id);
  const screen = await Screen.findById(req.params.id).populate(POPULATE);
  if (!screen) throw ApiError.notFound('Screen not found');
  const now = new Date();
  const contents = await activeContentMap([screen._id]);
  const items = contents.get(String(screen._id)) || [];
  const { nowPlaying, upcoming } = buildPlaylist(items, now);
  const recent = await PublishingLog.find({ screen: screen._id })
    .sort({ createdAt: -1 })
    .limit(5)
    .populate([{ path: 'announcement', select: 'title' }, { path: 'screen', select: 'name code slug' }, { path: 'initiatedBy', select: 'name role' }]);
  return ok(res, {
    ...enrich(screen, contents, now),
    activeContent: [...nowPlaying, ...upcoming].map((c) => ({ ...toDisplayItem(c), playingNow: nowPlaying.includes(c) })),
    recentDeliveries: recent.map(deliveryDTO),
  });
}

// GET /api/screens/:id/status
export async function getScreenStatus(req, res) {
  assertObjectId(req.params.id);
  const screen = await Screen.findById(req.params.id)
    .select('name code slug integrationMode isDemo displayStatus lastHeartbeatAt lastDisconnectAt lastStatusChangeAt lastSuccessfulDeliveryAt lastContentUpdateAt gateway controller capabilities')
    .populate({ path: 'gateway', select: 'name status lastHeartbeatAt lastDisconnectAt isSimulated isActive' })
    .lean();
  if (!screen) throw ApiError.notFound('Screen not found');

  return ok(res, {
    screenId: screen._id,
    name: screen.name,
    code: screen.code,
    integrationMode: screen.integrationMode,
    isDemo: screen.isDemo,
    displayStatus: screen.displayStatus,
    connectionStatus: effectiveConnectionStatus(screen),
    liveReceivers: screen.integrationMode === 'simulated' ? receiverCount(screen._id) : null,
    lastHeartbeatAt: screen.lastHeartbeatAt,
    lastDisconnectAt: screen.lastDisconnectAt,
    lastStatusChangeAt: screen.lastStatusChangeAt,
    lastSuccessfulDeliveryAt: screen.lastSuccessfulDeliveryAt,
    lastContentUpdateAt: screen.lastContentUpdateAt,
    gateway: screen.gateway
      ? { id: screen.gateway._id, name: screen.gateway.name, status: gatewayStatus(screen.gateway), isSimulated: screen.gateway.isSimulated }
      : null,
    displayConfirmationSupported: Boolean(screen.capabilities?.displayConfirmation),
    note: statusNote(screen),
    checkedAt: new Date().toISOString(),
  });
}

// ------------------------------------------------------------------ registration (Super Admin)

async function assertRefs(body) {
  if (body.campus && !(await Campus.exists({ _id: body.campus }))) throw ApiError.badRequest('Campus not found', [{ field: 'campus', message: 'Campus not found' }]);
  if (body.departments?.length) {
    const n = await Department.countDocuments({ _id: { $in: body.departments } });
    if (n !== new Set(body.departments).size) throw ApiError.badRequest('Department not found', [{ field: 'departments', message: 'Unknown department' }]);
  }
  if (body.gateway) {
    const gw = await Gateway.findById(body.gateway).lean();
    if (!gw) throw ApiError.badRequest('Gateway not found', [{ field: 'gateway', message: 'Unknown gateway' }]);
    if (body.integrationMode === 'hardware' && gw.isSimulated) {
      throw ApiError.badRequest('A hardware screen needs a physical gateway', [{ field: 'gateway', message: 'Choose a physical gateway' }]);
    }
  }
}

// POST /api/screens
export async function createScreen(req, res) {
  const body = req.body;
  if (!body.campus) body.campus = (await Campus.findOne({ isActive: true }).sort({ createdAt: 1 }).select('_id').lean())?._id;
  if (!body.campus) throw ApiError.badRequest('Create a campus first');
  if (!body.gateway && (body.integrationMode || 'simulated') === 'simulated') {
    body.gateway = (await Gateway.findOne({ isSimulated: true }).select('_id').lean())?._id || null;
  }
  await assertRefs(body);
  const screen = new Screen({ ...body, isDemo: false, createdBy: req.user.id });
  await screen.save();
  await recordAudit(req, { action: 'screen.register', entityType: 'Screen', entityId: screen._id, message: `Registered screen "${screen.name}" (${screen.code})`, metadata: { integrationMode: screen.integrationMode } });
  await screen.populate(POPULATE);
  return created(res, enrich(screen, new Map(), new Date()));
}

// PUT /api/screens/:id
export async function updateScreen(req, res) {
  assertObjectId(req.params.id);
  const screen = await Screen.findById(req.params.id);
  if (!screen) throw ApiError.notFound('Screen not found');
  const body = req.body;
  await assertRefs({ ...body, integrationMode: body.integrationMode ?? screen.integrationMode });

  const before = { displayStatus: screen.displayStatus, integrationMode: screen.integrationMode, gateway: String(screen.gateway || '') };
  const plain = screen.toObject();
  for (const [k, v] of Object.entries(body)) {
    if (k === 'dimensions' || k === 'controller' || k === 'capabilities') {
      screen.set(k, { ...(plain[k] || {}), ...v }); // merge nested settings, keep unspecified ones
    } else {
      screen.set(k, v);
    }
  }
  await screen.save();
  await recordAudit(req, {
    action: 'screen.update',
    entityType: 'Screen',
    entityId: screen._id,
    message: `Updated screen "${screen.name}"`,
    metadata: { fields: Object.keys(body), before, after: { displayStatus: screen.displayStatus, integrationMode: screen.integrationMode } },
  });
  await refreshScreens([screen._id]); // e.g. maintenance banner / new dimensions on open display pages
  await screen.populate(POPULATE);
  const contents = await activeContentMap([screen._id]);
  return ok(res, enrich(screen, contents, new Date()));
}

// POST /api/screens/:id/display-key  (returns the key ONCE)
export async function createDisplayKey(req, res) {
  assertObjectId(req.params.id);
  const key = await issueDisplayKey(req.params.id);
  await recordAudit(req, { action: 'screen.display_key', entityType: 'Screen', entityId: req.params.id, message: 'Issued a new display key' });
  return ok(res, { key, note: 'Copy it now — it is not shown again. Open the display page as /display/<slug>?key=<key>.' });
}

// DELETE /api/screens/:id/display-key
export async function deleteDisplayKey(req, res) {
  assertObjectId(req.params.id);
  await clearDisplayKey(req.params.id);
  await recordAudit(req, { action: 'screen.display_key_removed', entityType: 'Screen', entityId: req.params.id, message: 'Removed display key (page is open to anyone with the link)' });
  return ok(res, { removed: true });
}

// GET /api/screens/:id/history
export async function getScreenHistory(req, res) {
  assertObjectId(req.params.id);
  const q = req.validatedQuery;
  const { items, meta } = await listDeliveries({ ...q, screen: req.params.id });
  return ok(res, items, meta);
}

// GET /api/screens/monitoring/summary
export async function getMonitoringSummary(_req, res) {
  const now = new Date();
  const screens = await Screen.find({ isActive: true }).populate(POPULATE).sort({ name: 1 });
  const contents = await activeContentMap(screens.map((s) => s._id));
  const list = screens.map((s) => enrich(s, contents, now));
  const counts = { total: list.length, online: 0, offline: 0, unknown: 0, maintenance: 0, disabled: 0, simulated: 0, hardware: 0 };
  for (const s of list) {
    counts[s.connectionStatus] += 1;
    if (s.displayStatus !== 'active') counts[s.displayStatus] += 1;
    counts[s.integrationMode] += 1;
  }
  const since = new Date(now.getTime() - 24 * 3600e3);
  const [failures, byState] = await Promise.all([
    PublishingLog.find({ state: { $in: ['failed', 'unknown'] }, createdAt: { $gte: since } })
      .sort({ createdAt: -1 })
      .limit(10)
      .populate([{ path: 'announcement', select: 'title' }, { path: 'screen', select: 'name code slug' }, { path: 'initiatedBy', select: 'name role' }]),
    PublishingLog.aggregate([{ $match: { createdAt: { $gte: since } } }, { $group: { _id: '$state', n: { $sum: 1 } } }]),
  ]);
  return ok(res, {
    counts,
    screens: list,
    gateways: await listGateways(),
    last24h: Object.fromEntries(byState.map((r) => [r._id, r.n])),
    recentProblems: failures.map(deliveryDTO),
    generatedAt: now.toISOString(),
  });
}
