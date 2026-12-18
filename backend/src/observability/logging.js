import crypto from 'node:crypto';
import morgan from 'morgan';

/**
 * Phase 11: request IDs and access logging.
 *  - Every request gets an id (X-Request-Id, accepted from a trusted proxy when well-formed) that
 *    appears in the access log, in error logs and in the response header, so an error a user
 *    reports can be found in the logs.
 *  - Query values that act as credentials (signed media URLs, tokens) are redacted from logs.
 *  - LOG_FORMAT: dev (coloured, development), combined (Apache style) or json (one JSON object per
 *    line — for log collectors such as Render, Loki, CloudWatch).
 * Request bodies, cookies and Authorization headers are never logged.
 */
const REDACT_PARAMS = /([?&](?:sig|signature|token|access_token|key|apikey|api_key|exp|code)=)[^&#]*/gi;
export const redactUrl = (url = '') => String(url).replace(REDACT_PARAMS, '$1[redacted]');

export function requestId(req, res, next) {
  const incoming = req.get('x-request-id');
  req.id = incoming && /^[A-Za-z0-9_-]{8,64}$/.test(incoming) ? incoming : crypto.randomUUID();
  res.setHeader('X-Request-Id', req.id);
  next();
}

morgan.token('id', (req) => req.id || '-');
morgan.token('safe-url', (req) => redactUrl(req.originalUrl || req.url));
morgan.token('user', (req) => (req.user?.id ? String(req.user.id) : '-'));

const FORMATS = {
  dev: ':method :safe-url :status :response-time ms - :res[content-length] [:id]',
  combined: ':remote-addr - :user [:date[clf]] ":method :safe-url HTTP/:http-version" :status :res[content-length] ":referrer" ":user-agent" :response-time ms :id',
  json: (tokens, req, res) =>
    JSON.stringify({
      level: res.statusCode >= 500 ? 'error' : res.statusCode >= 400 ? 'warn' : 'info',
      time: new Date().toISOString(),
      msg: 'http',
      id: req.id,
      method: tokens.method(req, res),
      url: redactUrl(req.originalUrl || req.url),
      status: Number(tokens.status(req, res)) || null,
      ms: Number(tokens['response-time'](req, res)) || null,
      bytes: Number(tokens.res(req, res, 'content-length')) || null,
      ip: tokens['remote-addr'](req, res),
      user: req.user?.id ? String(req.user.id) : null,
    }),
};

export function accessLog(format) {
  const f = FORMATS[format] || FORMATS.combined;
  // Health probes every few seconds would drown the log.
  return morgan(f, { skip: (req) => req.originalUrl?.startsWith('/api/health') });
}
