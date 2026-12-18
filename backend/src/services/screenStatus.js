import { env } from '../config/env.js';

/**
 * Derive a screen's connection status from evidence, never from assumptions.
 *  - No heartbeat ever received            -> "unknown"
 *  - Heartbeat within the timeout window   -> "online"  (gateway/receiver reachable)
 *  - Heartbeat older than the timeout      -> "offline"
 * "online" describes connectivity only; it is NOT proof that content is visible on the LED.
 */
export function effectiveConnectionStatus(screen, now = new Date(), timeoutSeconds = env.screenHeartbeatTimeoutSeconds) {
  if (!screen?.lastHeartbeatAt) return 'unknown';
  // Phase 5: a receiver/gateway that disconnected after its last heartbeat is offline immediately.
  if (screen.lastDisconnectAt && new Date(screen.lastDisconnectAt) >= new Date(screen.lastHeartbeatAt)) return 'offline';
  const ageMs = now.getTime() - new Date(screen.lastHeartbeatAt).getTime();
  return ageMs <= timeoutSeconds * 1000 ? 'online' : 'offline';
}

export function statusNote(screen) {
  if (screen.isDemo) {
    return 'Demo record. Content is rendered only in the browser LED simulator — no physical screen is connected.';
  }
  if (screen.integrationMode === 'simulated') {
    return 'Simulated screen. Content is rendered only in the browser LED simulator.';
  }
  if (!screen.gateway) {
    return 'Hardware screen without a gateway — cannot be reached.';
  }
  if (screen.controller?.protocol === 'usb_file') {
    return 'Controller supports USB file upload only. Publishing requires a technician-assisted workflow.';
  }
  if (screen.controller?.brand === 'unknown' || screen.controller?.protocol === 'unknown') {
    return 'Controller model/protocol not yet identified. No adapter is available until documented specs are obtained.';
  }
  return 'Hardware screen. Status reflects gateway heartbeat, not confirmed display output.';
}

export function toScreenDTO(screen, now = new Date()) {
  const obj = typeof screen.toObject === 'function' ? screen.toObject() : { ...screen };
  return {
    ...obj,
    connectionStatus: effectiveConnectionStatus(obj, now),
    statusNote: statusNote(obj),
  };
}
