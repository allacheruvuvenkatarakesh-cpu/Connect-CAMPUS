/**
 * The access token lives ONLY in memory (never localStorage/sessionStorage), so an XSS bug
 * cannot read a long-lived credential. After a page reload the app gets a new access token
 * from the httpOnly refresh cookie via POST /api/auth/refresh.
 */
let accessToken = null;

export const tokenStore = {
  get: () => accessToken,
  set: (token) => {
    accessToken = token || null;
  },
  clear: () => {
    accessToken = null;
  },
};

/** Fired when the session can no longer be renewed; AuthProvider listens for it. */
export const SESSION_EXPIRED_EVENT = 'auth:session-expired';

export function notifySessionExpired(reason) {
  window.dispatchEvent(new CustomEvent(SESSION_EXPIRED_EVENT, { detail: { reason } }));
}
