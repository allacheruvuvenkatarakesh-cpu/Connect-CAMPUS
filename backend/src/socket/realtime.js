import { registerDisplayNamespace } from '../services/displayService.js';
import { registerGatewayNamespace } from '../services/gatewayService.js';
import { initSocket } from './index.js';

/**
 * Start all Socket.IO channels on the HTTP server:
 *   "/"         signed-in users (JWT)            notifications, workflow, screen/delivery status
 *   "/display"  live display pages (screen slug + optional display key)   content push
 *   "/gateway"  gateway agents (gateway id + API key)                     delivery + heartbeats
 */
export function initRealtime(httpServer) {
  const io = initSocket(httpServer);
  registerDisplayNamespace(io);
  registerGatewayNamespace(io);
  return io;
}
