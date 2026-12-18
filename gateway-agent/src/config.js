/**
 * Gateway agent configuration — environment variables only (never hard-coded secrets).
 *
 *   GATEWAY_SERVER_URL        Backend base URL, e.g. https://campusconnect.college.edu
 *   GATEWAY_ID                Gateway id shown when the gateway was registered
 *   GATEWAY_API_KEY           Gateway key shown ONCE at registration (gk_…); keep it secret
 *   GATEWAY_CONTROLLERS_FILE  Which adapter serves which screen (default ./controllers.json)
 *   GATEWAY_DATA_DIR          Offline queue, outbox and log (default ./data)
 *   GATEWAY_ALLOW_INSECURE    "true" to allow http:// (only on a trusted LAN or localhost)
 *   GATEWAY_TLS_CA_FILE       Extra CA certificate (PEM) for a campus server with a private CA
 *   GATEWAY_HEARTBEAT_SECONDS, GATEWAY_MAX_ATTEMPTS, GATEWAY_RETRY_BASE_MS, GATEWAY_RETRY_MAX_MS,
 *   GATEWAY_QUEUE_LIMIT, GATEWAY_PREVIEW_PORT (0 = off), GATEWAY_LOG_LEVEL
 *   MOCK_CONTROLLER_MODE      ok | offline | reject | slow | flaky  (mock adapter only)
 */
import fs from 'node:fs';
import path from 'node:path';

const int = (v, d, min, max) => {
  const n = Number.parseInt(v, 10);
  if (!Number.isFinite(n)) return d;
  return Math.min(max, Math.max(min, n));
};

export class ConfigError extends Error {
  constructor(problems) {
    super(`Gateway configuration problems:\n - ${problems.join('\n - ')}`);
    this.problems = problems;
  }
}

/** Build and validate the configuration. Throws ConfigError listing every problem. */
export function loadConfig(env = process.env, { cwd = process.cwd() } = {}) {
  const problems = [];
  const serverUrl = String(env.GATEWAY_SERVER_URL || '').trim().replace(/\/+$/, '');
  const allowInsecure = env.GATEWAY_ALLOW_INSECURE === 'true';
  let url = null;
  if (!serverUrl) problems.push('GATEWAY_SERVER_URL is required (the CampusConnect backend address)');
  else {
    try {
      url = new URL(serverUrl);
      if (!['https:', 'http:'].includes(url.protocol)) problems.push('GATEWAY_SERVER_URL must be http(s)');
      const local = ['localhost', '127.0.0.1', '::1', '[::1]'].includes(url.hostname);
      if (url.protocol === 'http:' && !allowInsecure && !local) problems.push('GATEWAY_SERVER_URL uses http:// — use https://, or set GATEWAY_ALLOW_INSECURE=true only on a trusted network');
      if (url.username || url.password) problems.push('Do not put credentials in GATEWAY_SERVER_URL');
    } catch {
      problems.push('GATEWAY_SERVER_URL is not a valid URL');
    }
  }
  const gatewayId = String(env.GATEWAY_ID || '').trim();
  if (!/^[a-f0-9]{24}$/i.test(gatewayId)) problems.push('GATEWAY_ID must be the 24-character gateway id from the CampusConnect gateway registration');
  const apiKey = String(env.GATEWAY_API_KEY || '').trim();
  if (!/^gk_[A-Za-z0-9_-]{20,}$/.test(apiKey)) problems.push('GATEWAY_API_KEY must be the gk_… key shown when the gateway was registered');

  const dataDir = path.resolve(cwd, env.GATEWAY_DATA_DIR || './data');
  const controllersFile = path.resolve(cwd, env.GATEWAY_CONTROLLERS_FILE || './controllers.json');
  let ca;
  if (env.GATEWAY_TLS_CA_FILE) {
    try {
      ca = fs.readFileSync(path.resolve(cwd, env.GATEWAY_TLS_CA_FILE), 'utf8');
    } catch {
      problems.push(`GATEWAY_TLS_CA_FILE cannot be read: ${env.GATEWAY_TLS_CA_FILE}`);
    }
  }
  const mockMode = String(env.MOCK_CONTROLLER_MODE || 'ok');
  if (!['ok', 'offline', 'reject', 'slow', 'flaky'].includes(mockMode)) problems.push('MOCK_CONTROLLER_MODE must be ok, offline, reject, slow or flaky');
  if (problems.length) throw new ConfigError(problems);

  return Object.freeze({
    serverUrl,
    gatewayId,
    apiKey,
    allowInsecure,
    ca,
    dataDir,
    controllersFile,
    heartbeatMs: int(env.GATEWAY_HEARTBEAT_SECONDS, 30, 5, 600) * 1000,
    ackTimeoutMs: int(env.GATEWAY_ACK_TIMEOUT_MS, 8000, 500, 60000),
    maxAttempts: int(env.GATEWAY_MAX_ATTEMPTS, 5, 1, 20),
    retryBaseMs: int(env.GATEWAY_RETRY_BASE_MS, 2000, 10, 600000),
    retryMaxMs: int(env.GATEWAY_RETRY_MAX_MS, 60000, 10, 3600000),
    queueLimit: int(env.GATEWAY_QUEUE_LIMIT, 500, 1, 100000),
    previewPort: int(env.GATEWAY_PREVIEW_PORT, 8787, 0, 65535),
    previewHost: '127.0.0.1', // the simulator preview is never exposed on the network
    logLevel: ['debug', 'info', 'warn', 'error'].includes(env.GATEWAY_LOG_LEVEL) ? env.GATEWAY_LOG_LEVEL : 'info',
    mockMode,
    controllerSecrets: Object.fromEntries(Object.entries(env).filter(([k, v]) => /^CONTROLLER_SECRET_[A-Z0-9_]+$/.test(k) && v)),
  });
}

/**
 * controllers.json — which adapter serves which screen:
 * { "screens": { "<screenId>": { "adapter": "mock", "label": "Main gate", "settings": { … } } } }
 * Screens not listed get NO adapter: the gateway refuses their jobs (code NO_ADAPTER).
 * Settings may name secrets only indirectly ("secretEnv": "CONTROLLER_SECRET_MAIN").
 */
export function loadControllers(file, { known = [] } = {}) {
  const problems = [];
  let raw;
  try {
    raw = JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (err) {
    throw new ConfigError([`Cannot read ${file}: ${err.code === 'ENOENT' ? 'file not found (copy controllers.example.json)' : 'invalid JSON'}`]);
  }
  const screens = raw?.screens;
  if (!screens || typeof screens !== 'object' || Array.isArray(screens)) throw new ConfigError(['controllers.json needs a "screens" object']);
  const out = {};
  for (const [screenId, c] of Object.entries(screens)) {
    if (!/^[a-f0-9]{24}$/i.test(screenId)) problems.push(`"${screenId}" is not a CampusConnect screen id`);
    if (!c || typeof c !== 'object') {
      problems.push(`${screenId}: entry must be an object`);
      continue;
    }
    if (!known.includes(c.adapter)) problems.push(`${screenId}: adapter "${c.adapter}" is not installed (available: ${known.join(', ')})`);
    const settings = c.settings && typeof c.settings === 'object' ? c.settings : {};
    for (const [k, v] of Object.entries(settings)) {
      if (/password|secret|token|key/i.test(k) && k !== 'secretEnv') problems.push(`${screenId}: put secrets in the environment (settings.secretEnv: "CONTROLLER_SECRET_…"), not in "${k}"`);
      if (k === 'secretEnv' && !/^CONTROLLER_SECRET_[A-Z0-9_]+$/.test(String(v))) problems.push(`${screenId}: secretEnv must name a CONTROLLER_SECRET_* variable`);
    }
    out[screenId] = { adapter: c.adapter, label: String(c.label || screenId).slice(0, 100), settings };
  }
  if (problems.length) throw new ConfigError(problems);
  return out;
}
