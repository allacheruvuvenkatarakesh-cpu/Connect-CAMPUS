import axios from 'axios';
import { notifySessionExpired, tokenStore } from '../auth/tokenStore.js';

export const API_BASE_URL = import.meta.env.VITE_API_URL || '/api';

const COMMON = {
  baseURL: API_BASE_URL,
  timeout: 15000,
  withCredentials: true, // send the httpOnly refresh cookie to /api/auth/*
  headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'XMLHttpRequest' },
};

export const api = axios.create(COMMON);
// Separate instance without interceptors, used only to refresh (avoids recursion).
const refreshClient = axios.create(COMMON);

/**
 * Normalise every failure into { status, code, message, details } so pages can show
 * a consistent error state. Distinguishes "backend unreachable" from API errors.
 */
export function toApiError(err) {
  if (err?.response) {
    const body = err.response.data;
    return {
      status: err.response.status,
      code: body?.error?.code || 'HTTP_ERROR',
      message: body?.error?.message || `Request failed with status ${err.response.status}`,
      details: body?.error?.details,
    };
  }
  if (err?.code === 'ECONNABORTED') {
    return { status: 0, code: 'TIMEOUT', message: 'The server took too long to respond.' };
  }
  if (err?.code === 'ERR_CANCELED') return { status: 0, code: 'ERR_CANCELED', message: 'Request cancelled' };
  return {
    status: 0,
    code: 'NETWORK_ERROR',
    message: 'Cannot reach the server. Check that the backend is running and you are online.',
  };
}

// ---- refresh (single-flight: concurrent 401s share one refresh request) ----
let refreshPromise = null;

/** Returns the session ({ accessToken, user, ... }) or throws a normalised error. */
export function refreshSession() {
  if (!refreshPromise) {
    refreshPromise = refreshClient
      .post('/auth/refresh')
      .then((res) => {
        tokenStore.set(res.data.data.accessToken);
        return res.data.data;
      })
      .catch((err) => {
        tokenStore.clear();
        throw toApiError(err);
      })
      .finally(() => {
        refreshPromise = null;
      });
  }
  return refreshPromise;
}

api.interceptors.request.use((config) => {
  const token = tokenStore.get();
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

const SESSION_DEAD = new Set(['SESSION_REVOKED', 'ACCOUNT_DISABLED', 'INVALID_TOKEN']);

api.interceptors.response.use(
  (res) => res,
  async (err) => {
    const original = err.config;
    const code = err.response?.data?.error?.code;
    if (err.response?.status === 401 && code === 'TOKEN_EXPIRED' && original && !original._retried) {
      original._retried = true;
      try {
        await refreshSession();
        original.headers.Authorization = `Bearer ${tokenStore.get()}`;
        return api(original);
      } catch (refreshErr) {
        notifySessionExpired(refreshErr.code);
        return Promise.reject(err);
      }
    }
    if (err.response?.status === 401 && SESSION_DEAD.has(code)) {
      tokenStore.clear();
      notifySessionExpired(code);
    }
    return Promise.reject(err);
  },
);

/** Unwrap the { success, data, meta } envelope and normalise errors. */
async function call(method, url, body, config) {
  try {
    const res = await api.request({ method, url, data: body, ...config });
    return { data: res.data.data, meta: res.data.meta };
  } catch (err) {
    throw toApiError(err);
  }
}

export const get = (url, config) => call('get', url, undefined, config);
export const post = (url, body, config) => call('post', url, body, config);
export const put = (url, body, config) => call('put', url, body, config);
export const del = (url, config) => call('delete', url, undefined, config);
