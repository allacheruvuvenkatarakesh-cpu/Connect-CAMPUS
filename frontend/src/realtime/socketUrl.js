import { API_BASE_URL } from '../api/client.js';

/**
 * Socket.IO server URL: VITE_SOCKET_URL, else the API origin (VITE_API_URL without "/api"),
 * else the page origin (development: Vite proxies /socket.io to the backend).
 */
export function socketUrl() {
  if (import.meta.env.VITE_SOCKET_URL) return import.meta.env.VITE_SOCKET_URL;
  if (/^https?:\/\//.test(API_BASE_URL)) return new URL(API_BASE_URL).origin;
  return window.location.origin;
}

/** Absolute URL for a server-relative media link ("/api/media/…") when the API is on another origin. */
export function absoluteMediaUrl(url) {
  if (!url || /^(https?:|blob:|data:)/.test(url)) return url;
  if (/^https?:\/\//.test(API_BASE_URL)) return new URL(url, new URL(API_BASE_URL).origin).toString();
  return url;
}
