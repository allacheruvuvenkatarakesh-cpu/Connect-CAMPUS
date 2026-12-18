/**
 * Logger with secret redaction. Writes JSON lines to <dataDir>/gateway.log (rotated at 5 MB)
 * and a short line to the console. Secrets (API key, controller secrets, gk_… keys,
 * Authorization values) are replaced by [redacted] before anything is written.
 */
import fs from 'node:fs';
import path from 'node:path';

const LEVELS = { debug: 10, info: 20, warn: 30, error: 40 };
const MAX_BYTES = 5 * 1024 * 1024;

export function redact(value, secrets = []) {
  let s = typeof value === 'string' ? value : JSON.stringify(value);
  for (const secret of secrets) if (secret && String(secret).length >= 6) s = s.split(String(secret)).join('[redacted]');
  return s
    .replace(/gk_[A-Za-z0-9_-]{8,}/g, 'gk_[redacted]')
    .replace(/(bearer|basic)\s+[A-Za-z0-9._~+/=-]+/gi, '$1 [redacted]')
    .replace(/(authorization|api[-_]?key|password|secret|token)(["'\s:=]+)(?!bearer|basic)([^"'\s,}]+)/gi, '$1$2[redacted]');
}

export function createLogger({ dir, level = 'info', secrets = [], console: out = console, file = true } = {}) {
  const min = LEVELS[level] ?? 20;
  const logFile = dir && file ? path.join(dir, 'gateway.log') : null;
  if (logFile) fs.mkdirSync(dir, { recursive: true });
  const write = (lvl, msg, meta) => {
    if (LEVELS[lvl] < min) return;
    const line = redact({ at: new Date().toISOString(), level: lvl, msg, ...(meta ? { meta } : {}) }, secrets);
    if (logFile) {
      try {
        if (fs.existsSync(logFile) && fs.statSync(logFile).size > MAX_BYTES) fs.renameSync(logFile, `${logFile}.1`);
        fs.appendFileSync(logFile, `${line}\n`);
      } catch {
        // logging must never stop the gateway
      }
    }
    const text = redact(`${msg}${meta ? ` ${JSON.stringify(meta)}` : ''}`, secrets);
    (lvl === 'error' ? out.error : lvl === 'warn' ? out.warn : out.log).call(out, `[gateway] ${lvl.toUpperCase()} ${text}`);
  };
  return { debug: (m, x) => write('debug', m, x), info: (m, x) => write('info', m, x), warn: (m, x) => write('warn', m, x), error: (m, x) => write('error', m, x) };
}
