import webpush from 'web-push';

/**
 * Phase 10: push providers.
 *
 *  webpush  Standard Web Push (RFC 8030/8291/8292) with VAPID keys. The browser decides the push
 *           service: Chrome on Android uses Firebase Cloud Messaging (fcm.googleapis.com), Firefox
 *           uses Mozilla's service, Safari uses Apple's. No Firebase project or SDK is needed.
 *  log      Development only. Nothing leaves the server; sends are recorded in memory and every
 *           result is marked simulated. It has throw-away VAPID keys so browsers can still subscribe.
 *  disabled No pushes. Notifications still appear in the in-app notification center.
 *
 * send() resolves to { ok, statusCode, gone, retryable, code, simulated } and never throws.
 * "ok" means the push SERVICE accepted the message — not that the user saw it.
 */

function classify(statusCode) {
  if (statusCode >= 200 && statusCode < 300) return { ok: true, gone: false, retryable: false, code: 'ACCEPTED' };
  if (statusCode === 404 || statusCode === 410) return { ok: false, gone: true, retryable: false, code: 'SUBSCRIPTION_EXPIRED' };
  if (statusCode === 413) return { ok: false, gone: false, retryable: false, code: 'PAYLOAD_TOO_LARGE' };
  if (statusCode === 429) return { ok: false, gone: false, retryable: true, code: 'RATE_LIMITED' };
  if (statusCode >= 500) return { ok: false, gone: false, retryable: true, code: 'PUSH_SERVICE_ERROR' };
  if (statusCode === 401 || statusCode === 403) return { ok: false, gone: false, retryable: false, code: 'VAPID_REJECTED' };
  return { ok: false, gone: false, retryable: false, code: `HTTP_${statusCode}` };
}

export class WebPushProvider {
  constructor({ vapidPublicKey, vapidPrivateKey, vapidSubject, timeoutMs = 10000, fetchImpl = globalThis.fetch }) {
    this.name = 'webpush';
    this.simulated = false;
    this.publicKey = vapidPublicKey;
    this.vapid = { subject: vapidSubject, publicKey: vapidPublicKey, privateKey: vapidPrivateKey };
    this.timeoutMs = timeoutMs;
    this.fetch = fetchImpl;
  }

  async send(subscription, payload, { ttlSeconds = 86400, urgency = 'normal', topic } = {}) {
    let details;
    try {
      details = webpush.generateRequestDetails(subscription, JSON.stringify(payload), {
        vapidDetails: this.vapid,
        TTL: ttlSeconds,
        urgency,
        ...(topic ? { topic } : {}),
        contentEncoding: 'aes128gcm',
      });
    } catch (err) {
      return { ok: false, gone: false, retryable: false, code: 'ENCRYPTION_FAILED', statusCode: 0, detail: err.message.slice(0, 120) };
    }
    try {
      const res = await this.fetch(details.endpoint, {
        method: details.method,
        headers: details.headers,
        body: details.body,
        redirect: 'error',
        signal: AbortSignal.timeout(this.timeoutMs),
      });
      return { ...classify(res.status), statusCode: res.status, simulated: false };
    } catch (err) {
      const timeout = err?.name === 'TimeoutError' || err?.name === 'AbortError';
      return { ok: false, gone: false, retryable: true, code: timeout ? 'TIMEOUT' : 'NETWORK_ERROR', statusCode: 0, simulated: false };
    }
  }
}

export class LogPushProvider {
  constructor() {
    this.name = 'log';
    this.simulated = true;
    const keys = webpush.generateVAPIDKeys();
    this.publicKey = keys.publicKey;
    this.sent = []; // { endpointHost, payload, options, at } — newest last, capped
  }

  async send(subscription, payload, options = {}) {
    let host = '';
    try {
      host = new URL(subscription.endpoint).host;
    } catch {
      // ignore
    }
    this.sent.push({ endpointHost: host, payload, options, at: new Date() });
    if (this.sent.length > 500) this.sent.shift();
    return { ok: true, gone: false, retryable: false, code: 'SIMULATED', statusCode: 201, simulated: true };
  }
}

export class DisabledPushProvider {
  constructor() {
    this.name = 'disabled';
    this.simulated = false;
    this.publicKey = '';
  }

  async send() {
    return { ok: false, gone: false, retryable: false, code: 'PUSH_DISABLED', statusCode: 0 };
  }
}

export function createPushProvider(cfg) {
  if (cfg.provider === 'webpush') return new WebPushProvider(cfg);
  if (cfg.provider === 'log') return new LogPushProvider();
  return new DisabledPushProvider();
}
