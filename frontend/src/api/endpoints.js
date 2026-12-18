import { del, get, post, put } from './client.js';

// Keep these paths in sync with backend/src/routes/*.js
export const healthApi = {
  get: (config) => get('/health', config),
};

export const authApi = {
  login: (email, password) => post('/auth/login', { email, password }),
  signupConfig: (config) => get('/auth/signup-config', config),
  signup: (body) => post('/auth/signup', body),
  logout: () => post('/auth/logout'),
  logoutAll: () => post('/auth/logout-all'),
  profile: (config) => get('/auth/profile', config),
  updateProfile: (body) => put('/auth/profile', body),
  changePassword: (currentPassword, newPassword) => put('/auth/password', { currentPassword, newPassword }),
};

export const usersApi = {
  list: (params = {}, config = {}) => get('/users', { ...config, params }),
  get: (id, config) => get(`/users/${id}`, config),
  create: (body) => post('/users', body),
  update: (id, body) => put(`/users/${id}`, body),
  resetPassword: (id, newPassword) => post(`/users/${id}/reset-password`, { newPassword }),
  remove: (id) => del(`/users/${id}`),
};

export const announcementsApi = {
  list: (params = {}, config = {}) => get('/announcements', { ...config, params }),
  stats: (config) => get('/announcements/stats', config),
  activity: (params = {}, config = {}) => get('/announcements/history', { ...config, params }),
  get: (id, config) => get(`/announcements/${id}`, config),
  history: (id, config) => get(`/announcements/${id}/history`, config),
  create: (body) => post('/announcements', body),
  update: (id, body) => put(`/announcements/${id}`, body),
  remove: (id) => del(`/announcements/${id}`),
  submit: (id) => post(`/announcements/${id}/submit`),
};

export const approvalsApi = {
  summary: (config) => get('/approvals/summary', config),
  pending: (params = {}, config = {}) => get('/approvals/pending', { ...config, params }),
  history: (params = {}, config = {}) => get('/approvals/history', { ...config, params }),
  review: (id, config) => get(`/approvals/${id}`, config),
  approve: (id, comment = '') => post(`/approvals/${id}/approve`, comment ? { comment } : {}),
  reject: (id, reason) => post(`/approvals/${id}/reject`, { reason }),
};

export const notificationsApi = {
  list: (params = {}, config = {}) => get('/notifications', { ...config, params }),
  unreadCount: (config) => get('/notifications/unread-count', config),
  markRead: (id) => post(`/notifications/${id}/read`),
  markAllRead: () => post('/notifications/read-all'),
  // Phase 10: push notifications and preferences
  pushConfig: (config) => get('/notifications/push-config', config),
  preferences: (config) => get('/notifications/preferences', config),
  updatePreferences: (body) => put('/notifications/preferences', body),
  devices: (endpoint, config = {}) => get('/notifications/devices', { ...config, params: endpoint ? { endpoint } : {} }),
  registerDevice: (body) => post('/notifications/register-device', body),
  unregisterDevice: (body) => del('/notifications/unregister-device', { data: body }),
  testPush: () => post('/notifications/test-push', {}, { timeout: 30000 }),
};

/** Phase 10: mobile app (small responses; same visibility rules as the web app). */
export const mobileApi = {
  dashboard: (config) => get('/mobile/dashboard', config),
  feed: (params = {}, config = {}) => get('/mobile/announcements', { ...config, params }),
  announcement: (id, config) => get(`/mobile/announcements/${id}`, config),
  setState: (id, body) => put(`/mobile/announcements/${id}/state`, body),
  syncStates: (changes) => post('/mobile/announcements/state-sync', { changes }),
};

export const dashboardApi = {
  summary: (config) => get('/dashboard/summary', config),
};

export const screensApi = {
  list: (params = {}, config = {}) => get('/screens', { ...config, params }),
  get: (id, config) => get(`/screens/${id}`, config),
  status: (id, config) => get(`/screens/${id}/status`, config),
  history: (id, params = {}, config = {}) => get(`/screens/${id}/history`, { ...config, params }),
  monitoring: (config) => get('/screens/monitoring/summary', config),
  create: (body) => post('/screens', body),
  update: (id, body) => put(`/screens/${id}`, body),
  issueDisplayKey: (id) => post(`/screens/${id}/display-key`),
  removeDisplayKey: (id) => del(`/screens/${id}/display-key`),
  // Phase 9: hardware discovery profile (no secrets)
  hardware: (id, config) => get(`/screens/${id}/hardware`, config),
  updateHardware: (id, body) => put(`/screens/${id}/hardware`, body),
};

// Phase 5: publishing to screens and the public display feed
export const displayApi = {
  feed: (ident, key, config = {}) => get(`/display/screens/${encodeURIComponent(ident)}`, { ...config, params: key ? { key } : {} }),
  branding: (config) => get('/display/branding', config),
  updateBranding: (body) => put('/display/branding', body),
  publish: (announcementId, screenIds) => post('/display/publish', { announcementId, screenIds }),
  deliveries: (params = {}, config = {}) => get('/display/deliveries', { ...config, params }),
  retry: (deliveryId) => post(`/display/deliveries/${deliveryId}/retry`),
  removeContent: (contentId) => del(`/display/content/${contentId}`),
};

export const gatewaysApi = {
  list: (config) => get('/gateways', config),
  register: (body) => post('/gateways', body),
  update: (id, body) => put(`/gateways/${id}`, body),
  rotateKey: (id) => post(`/gateways/${id}/rotate-key`),
  // Phase 9
  status: (id, config) => get(`/gateways/${id}/status`, config),
  test: (id, screenIds) => post(`/gateways/${id}/test-connection`, screenIds ? { screenIds } : {}, { timeout: 30000 }),
};

export const referenceApi = {
  campuses: (config) => get('/campuses', config),
  departments: (config) => get('/departments', config),
};

/** Media is uploaded as the raw request body; the server checks the real type from the bytes. */
export const mediaApi = {
  upload: (file, { purpose = 'announcement', onProgress } = {}) =>
    post(`/media?purpose=${purpose}`, file, {
      headers: { 'Content-Type': file.type || 'application/octet-stream', 'X-File-Name': encodeURIComponent(file.name) },
      timeout: 5 * 60 * 1000,
      transformRequest: [(data) => data], // send the File as-is (no JSON encoding)
      onUploadProgress: onProgress ? (e) => e.total && onProgress(Math.round((e.loaded / e.total) * 100)) : undefined,
    }),
  list: (params = {}, config = {}) => get('/media', { ...config, params }),
  get: (id, config) => get(`/media/${id}`, config),
};

export const simulatorApi = {
  content: (screenId, config) => get(`/simulator/screens/${screenId}/content`, config),
};

// Phase 6: automatic scheduling
export const schedulesApi = {
  list: (params = {}, config = {}) => get('/schedules', { ...config, params }),
  dashboard: (config) => get('/schedules/dashboard', config),
  calendar: (params, config = {}) => get('/schedules/calendar', { ...config, params }),
  preview: (body, config = {}) => post('/schedules/preview', body, config),
  get: (id, config) => get(`/schedules/${id}`, config),
  create: (body) => post('/schedules', body),
  update: (id, body) => put(`/schedules/${id}`, body),
  cancel: (id, reason) => del(`/schedules/${id}`, { data: { reason } }),
};

// Phase 6: emergency alerts
export const emergencyApi = {
  list: (params = {}, config = {}) => get('/emergency', { ...config, params }),
  dashboard: (config) => get('/emergency/dashboard', config),
  get: (id, config) => get(`/emergency/${id}`, config),
  create: (body) => post('/emergency', body),
  approve: (id, body = {}) => post(`/emergency/${id}/approve`, body),
  reject: (id, reason) => post(`/emergency/${id}/reject`, { reason }),
  publish: (id) => post(`/emergency/${id}/publish`),
  cancel: (id, reason) => post(`/emergency/${id}/cancel`, { reason }),
};

/**
 * Phase 7 — AI announcement assistant. Every call only RETURNS text for the user to review;
 * nothing here saves, submits, approves or publishes. Keys stay on the server.
 */
const AI_TIMEOUT = { timeout: 60000 };
export const aiApi = {
  status: (config) => get('/ai/status', config),
  generate: (body) => post('/ai/generate-announcement', body, AI_TIMEOUT),
  translate: (body) => post('/ai/translate', body, AI_TIMEOUT),
  improve: (body) => post('/ai/improve-announcement', body, AI_TIMEOUT),
  summarize: (body) => post('/ai/summarize', body, AI_TIMEOUT),
  validate: (body) => post('/ai/validate-announcement', body, AI_TIMEOUT),
  /** Raw audio body; the server checks the real format from the bytes. */
  transcribe: (blob, language) =>
    post('/ai/transcribe', blob, {
      ...AI_TIMEOUT,
      headers: { 'Content-Type': blob.type || 'application/octet-stream', 'X-Speech-Language': language },
      transformRequest: [(data) => data],
    }),
};

/**
 * Phase 8 — ERP integration. Imports ERP data and makes announcement DRAFTS only; nothing here
 * submits, approves or publishes. Secrets are write-only (never returned by the server).
 */
const ERP_TIMEOUT = { timeout: 120000 };
export const erpApi = {
  dashboard: (config) => get('/erp/dashboard', config),
  connections: (config) => get('/erp/connections', config),
  connection: (id, config) => get(`/erp/connections/${id}`, config),
  createConnection: (body) => post('/erp/connections', body),
  updateConnection: (id, body) => put(`/erp/connections/${id}`, body),
  archiveConnection: (id) => del(`/erp/connections/${id}`),
  test: (body) => post('/erp/test-connection', body, ERP_TIMEOUT),
  sync: (connectionId, types) => post('/erp/sync', { connectionId, ...(types ? { types } : {}) }, ERP_TIMEOUT),
  history: (params = {}, config = {}) => get('/erp/sync-history', { ...config, params }),
  run: (id, config) => get(`/erp/sync-history/${id}`, config),
  records: (params = {}, config = {}) => get('/erp/imported-records', { ...config, params }),
  record: (id, config) => get(`/erp/records/${id}`, config),
  createDraft: (id, body = {}) => post(`/erp/records/${id}/create-announcement`, body, { timeout: 60000 }),
  ignore: (id, ignored) => post(`/erp/records/${id}/ignore`, { ignored }),
};

/** Phase 9 — LED jobs (one delivery of an APPROVED announcement to one screen). */
export const ledApi = {
  summary: (config) => get('/led/summary', config),
  jobs: (params = {}, config = {}) => get('/led/jobs', { ...config, params }),
  job: (id, config) => get(`/led/jobs/${id}`, config),
  create: (announcementId, screenIds, requestId) => post('/led/jobs', { announcementId, screenIds, ...(requestId ? { requestId } : {}) }, { timeout: 30000 }),
  retry: (id) => post(`/led/jobs/${id}/retry`, {}, { timeout: 30000 }),
};
