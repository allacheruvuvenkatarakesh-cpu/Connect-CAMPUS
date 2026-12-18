import 'dotenv/config';
import { parseKey } from '../utils/secretBox.js';

function int(value, fallback) {
  const n = Number.parseInt(value, 10);
  return Number.isFinite(n) ? n : fallback;
}

function bool(value, fallback) {
  if (value === undefined || value === '') return fallback;
  return ['1', 'true', 'yes', 'on'].includes(String(value).toLowerCase());
}

function isValidTimezone(tz) {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

// `node --test` sets NODE_TEST_CONTEXT in test processes; treat that as the test environment
// even if a local .env says NODE_ENV=development.
const nodeEnv = process.env.NODE_TEST_CONTEXT ? 'test' : process.env.NODE_ENV || 'development';
const isProduction = nodeEnv === 'production';
const isTest = nodeEnv === 'test';

// Tests get a fixed, obviously-fake secret so they never depend on a developer's .env.
const TEST_JWT_SECRET = 'test-only-secret-not-for-production-use-0123456789abcdef';

export const env = Object.freeze({
  nodeEnv,
  isProduction,
  isTest,
  port: int(process.env.PORT, 5000),
  mongodbUri: process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/smart_campus_led',
  corsOrigins: (process.env.CORS_ORIGINS || 'http://localhost:5173')
    .split(',')
    .map((o) => o.trim().replace(/\/$/, ''))
    .filter(Boolean),
  collegeTimezone: process.env.COLLEGE_TIMEZONE || 'Asia/Kolkata',

  // ---- Authentication (Phase 2) ----
  jwtSecret: isTest ? TEST_JWT_SECRET : process.env.JWT_SECRET || '',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '15m',
  jwtIssuer: process.env.JWT_ISSUER || 'smart-campus-led-api',
  jwtAudience: process.env.JWT_AUDIENCE || 'smart-campus-led-app',
  refreshTokenTtlDays: int(process.env.REFRESH_TOKEN_TTL_DAYS, 7),
  // Seconds during which re-using a just-rotated refresh token is treated as a benign
  // multi-tab race instead of token theft.
  refreshReuseGraceSeconds: int(process.env.REFRESH_REUSE_GRACE_SECONDS, 10),
  cookieSecure: bool(process.env.COOKIE_SECURE, isProduction),
  cookieSameSite: (process.env.COOKIE_SAMESITE || (isProduction ? 'none' : 'lax')).toLowerCase(),
  cookieDomain: process.env.COOKIE_DOMAIN || undefined,
  loginRateLimit: int(process.env.LOGIN_RATE_LIMIT, 10),
  maxFailedLogins: int(process.env.MAX_FAILED_LOGINS, 5),
  lockoutMinutes: int(process.env.LOCKOUT_MINUTES, 15),

  screenHeartbeatTimeoutSeconds: int(process.env.SCREEN_HEARTBEAT_TIMEOUT_SECONDS, 90),

  // ---- Phase 5: media & display engine ----
  uploadDir: process.env.UPLOAD_DIR || 'uploads',
  mediaUrlTtlSeconds: int(process.env.MEDIA_URL_TTL_SECONDS, 3600),
  // How long to wait for a simulated display / gateway to acknowledge a publish.
  displayAckTimeoutMs: int(process.env.DISPLAY_ACK_TIMEOUT_MS, isTest ? 400 : 4000),
  gatewayAckTimeoutMs: int(process.env.GATEWAY_ACK_TIMEOUT_MS, isTest ? 400 : 10000),
  apiRateLimit: int(process.env.API_RATE_LIMIT, 300),
  // Student self sign-up (college email domains only). Off unless both are set.
  signup: Object.freeze({
    enabled: bool(process.env.SIGNUP_ENABLED, false),
    domains: (process.env.SIGNUP_ALLOWED_DOMAINS || '').split(',').map((d) => d.trim().toLowerCase().replace(/^@/, '')).filter(Boolean),
    rateLimitPerHour: int(process.env.SIGNUP_RATE_LIMIT_PER_HOUR, 10),
  }),
  // Phase 11: operations
  trustProxy: int(process.env.TRUST_PROXY, 1),
  logFormat: ['dev', 'combined', 'json'].includes(process.env.LOG_FORMAT) ? process.env.LOG_FORMAT : isProduction ? 'json' : 'dev',
  mongodbMaxPoolSize: int(process.env.MONGODB_MAX_POOL_SIZE, 20),
  // Phase 6: background job worker (persistent MongoDB job queue)
  schedulerEnabled: process.env.SCHEDULER_ENABLED !== 'false' && !isTest,
  schedulerPollMs: int(process.env.SCHEDULER_POLL_MS, 5000),
  schedulerLeaseMs: int(process.env.SCHEDULER_LEASE_MS, 60000),
  schedulerPlanIntervalMs: int(process.env.SCHEDULER_PLAN_INTERVAL_MS, 60000),
  jobMaxAttempts: int(process.env.JOB_MAX_ATTEMPTS, 5),
  jobRetryBaseMs: int(process.env.JOB_RETRY_BASE_MS, isTest ? 10 : 15000),
  deliveryRetryLimit: int(process.env.DELIVERY_RETRY_LIMIT, 3),
  deliveryRetryDelayMs: int(process.env.DELIVERY_RETRY_DELAY_MS, isTest ? 10 : 120000),
  emergencySelfApproval: ['never', 'critical', 'all'].includes(process.env.EMERGENCY_SELF_APPROVAL) ? process.env.EMERGENCY_SELF_APPROVAL : 'critical',
  emergencyMaxHours: int(process.env.EMERGENCY_MAX_HOURS, 72),
  // Phase 7: AI assistant. The key is read ONLY here, on the server; it is never sent to browsers.
  ai: Object.freeze({
    provider: (process.env.AI_PROVIDER || 'openai').toLowerCase(), // openai | mock | disabled
    apiKey: process.env.OPENAI_API_KEY || '',
    baseUrl: (process.env.OPENAI_BASE_URL || 'https://api.openai.com/v1').replace(/\/$/, ''),
    model: process.env.OPENAI_MODEL || 'gpt-4o-mini',
    transcribeModel: process.env.OPENAI_TRANSCRIBE_MODEL || 'whisper-1',
    transcriptionEnabled: process.env.AI_TRANSCRIPTION_ENABLED !== 'false',
    timeoutMs: int(process.env.AI_TIMEOUT_MS, isTest ? 1500 : 30000),
    maxRetries: int(process.env.AI_MAX_RETRIES, 1),
    temperature: Number.isFinite(Number.parseFloat(process.env.AI_TEMPERATURE)) ? Number.parseFloat(process.env.AI_TEMPERATURE) : 0.2,
    maxInputChars: int(process.env.AI_MAX_INPUT_CHARS, 2000),
    maxAudioBytes: int(process.env.AI_MAX_AUDIO_BYTES, 10 * 1024 * 1024),
    rateLimitPerMinute: int(process.env.AI_RATE_LIMIT_PER_MINUTE, 10),
    rateLimitPerDay: int(process.env.AI_RATE_LIMIT_PER_DAY, 200),
  }),

  // Phase 9: LED jobs
  ledMaxRetries: int(process.env.LED_MAX_RETRIES, 5),
  ledDuplicateWindowMinutes: int(process.env.LED_DUPLICATE_WINDOW_MINUTES, 10),
  ledRateLimitPerMinute: int(process.env.LED_RATE_LIMIT_PER_MINUTE, 20),

  // Phase 10: mobile app and push notifications
  push: Object.freeze({
    // webpush = standard Web Push with VAPID keys (Chrome on Android delivers it through Firebase
    // Cloud Messaging); log = development only, nothing leaves the server; disabled = no pushes.
    provider: (() => {
      const p = (process.env.PUSH_PROVIDER || '').toLowerCase();
      if (['webpush', 'log', 'disabled'].includes(p)) return p;
      if (isTest) return 'log';
      return process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY ? 'webpush' : 'disabled';
    })(),
    vapidPublicKey: process.env.VAPID_PUBLIC_KEY || '',
    vapidPrivateKey: process.env.VAPID_PRIVATE_KEY || '',
    vapidSubject: process.env.VAPID_SUBJECT || '',
    // 32-byte key that encrypts stored push subscriptions (64 hex or 44 base64 characters).
    encryptionKey: process.env.PUSH_ENCRYPTION_KEY || (isTest ? 'a'.repeat(64) : ''),
    // Push services a subscription may point at (prevents the server being used to call other hosts).
    allowedHosts: (process.env.PUSH_ALLOWED_HOSTS || 'fcm.googleapis.com,android.googleapis.com,updates.push.services.mozilla.com,*.push.apple.com,*.notify.windows.com')
      .split(',')
      .map((h) => h.trim().toLowerCase())
      .filter(Boolean),
    // Tests and local development only: accept http://localhost endpoints. Ignored in production.
    allowInsecureEndpoints: !isProduction && bool(process.env.PUSH_ALLOW_INSECURE_ENDPOINTS, isTest),
    ttlSeconds: int(process.env.PUSH_TTL_SECONDS, 24 * 3600),
    // An emergency push that arrives hours late is misleading: it expires quickly.
    emergencyTtlSeconds: int(process.env.PUSH_EMERGENCY_TTL_SECONDS, 3600),
    timeoutMs: int(process.env.PUSH_TIMEOUT_MS, isTest ? 1500 : 10000),
    concurrency: int(process.env.PUSH_CONCURRENCY, 10),
    maxConsecutiveFailures: int(process.env.PUSH_MAX_CONSECUTIVE_FAILURES, 5),
    deviceRateLimitPerHour: int(process.env.PUSH_DEVICE_RATE_LIMIT_PER_HOUR, 30),
  }),
  mobileRateLimitPerMinute: int(process.env.MOBILE_RATE_LIMIT_PER_MINUTE, 120),

  // Phase 8: ERP integration
  erp: Object.freeze({
    // 32-byte key (64 hex chars or 44-char base64) that encrypts ERP secrets entered in the UI.
    // Without it, secrets can only come from ERP_CRED_* environment variables.
    encryptionKey: process.env.ERP_ENCRYPTION_KEY || '',
    // Comma-separated host names (or *.suffix) an ERP connection may call. Empty = any host
    // except loopback/link-local/metadata addresses (localhost is allowed outside production).
    allowedHosts: (process.env.ERP_ALLOWED_HOSTS || '').split(',').map((h) => h.trim().toLowerCase()).filter(Boolean),
    allowHttp: bool(process.env.ERP_ALLOW_HTTP, !isProduction),
    timeoutMs: int(process.env.ERP_TIMEOUT_MS, isTest ? 1500 : 15000),
    maxRetries: int(process.env.ERP_MAX_RETRIES, 1),
    maxResponseBytes: int(process.env.ERP_MAX_RESPONSE_BYTES, 5 * 1024 * 1024),
    maxRecordsPerEndpoint: int(process.env.ERP_MAX_RECORDS_PER_ENDPOINT, 2000),
    minSyncIntervalMinutes: int(process.env.ERP_MIN_SYNC_INTERVAL_MINUTES, 15),
    syncEnabled: bool(process.env.ERP_SYNC_ENABLED, true),
    rateLimitPerMinute: int(process.env.ERP_RATE_LIMIT_PER_MINUTE, 10),
  }),
});

/**
 * Fail fast on configuration that would make the system unsafe or broken.
 * Called once at server start (not on import, so tests can load modules freely).
 */
export function assertValidEnv() {
  const problems = [];
  if (!isValidTimezone(env.collegeTimezone)) {
    problems.push(`COLLEGE_TIMEZONE "${env.collegeTimezone}" is not a valid IANA timezone`);
  }
  if (!env.isTest && (!env.jwtSecret || env.jwtSecret.length < 32 || env.jwtSecret.startsWith('replace-'))) {
    problems.push('JWT_SECRET must be a random value of at least 32 characters (see .env.example)');
  }
  if (!['strict', 'lax', 'none'].includes(env.cookieSameSite)) {
    problems.push('COOKIE_SAMESITE must be strict, lax or none');
  }
  if (env.cookieSameSite === 'none' && !env.cookieSecure) {
    problems.push('COOKIE_SAMESITE=none requires COOKIE_SECURE=true (browsers reject it otherwise)');
  }
  if (env.erp.encryptionKey && !parseKey(env.erp.encryptionKey)) {
    problems.push('ERP_ENCRYPTION_KEY must be 32 bytes: 64 hex characters or 44 base64 characters (or leave it empty)');
  }
  if (env.push.provider === 'webpush') {
    if (!env.push.vapidPublicKey || !env.push.vapidPrivateKey) problems.push('PUSH_PROVIDER=webpush needs VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY (npm run push:keys)');
    if (!/^(mailto:|https:\/\/)/.test(env.push.vapidSubject)) problems.push('VAPID_SUBJECT must be a mailto: address or https:// URL of the college');
  }
  if (env.push.provider !== 'disabled' && !parseKey(env.push.encryptionKey)) {
    problems.push('PUSH_ENCRYPTION_KEY must be 32 bytes (64 hex or 44 base64 characters) when push is enabled');
  }
  if (env.isProduction && env.push.provider === 'log') problems.push('PUSH_PROVIDER=log is for development only');
  if (env.signup.enabled && !env.signup.domains.length) {
    problems.push('SIGNUP_ENABLED=true needs SIGNUP_ALLOWED_DOMAINS (the college email domain, e.g. college.edu)');
  }
  if (env.isProduction) {
    if (!process.env.MONGODB_URI) problems.push('MONGODB_URI is required in production');
    if (!env.cookieSecure) problems.push('COOKIE_SECURE must be true in production');
    if (env.corsOrigins.some((o) => o === '*')) {
      problems.push('CORS_ORIGINS must list explicit origins in production (no "*")');
    }
  }
  if (problems.length) {
    throw new Error(`Invalid environment configuration:\n - ${problems.join('\n - ')}`);
  }
}

export { isValidTimezone };
