import { Server } from 'socket.io';
import { env } from '../config/env.js';
import { User } from '../models/User.js';
import { verifyAccessToken } from '../services/tokenService.js';

/**
 * Authenticated Socket.IO server.
 *  - Clients connect with   io(url, { auth: { token: <access token> } })
 *  - The token is verified exactly like the REST API (signature, issuer, audience, expiry,
 *    active account, token version). Unauthenticated sockets are refused.
 *  - Each socket joins   user:<id>   and   role:<role>   rooms; the server only ever emits to
 *    those rooms, so a client cannot subscribe to someone else's events.
 *
 * Events emitted (Phase 4):
 *   notification:new        → recipient        { _id, type, title, message, link, createdAt, isRead }
 *   announcement:submitted  → approvers        { id, title, status, isEmergency }
 *   announcement:approved   → author, operators, approvers  { id, title, status }
 *   announcement:rejected   → author, approvers { id, title, status, reason }
 */
let io = null;

function authError(code, message) {
  const err = new Error(message || code);
  err.data = { code };
  return err;
}

export function initSocket(httpServer) {
  io = new Server(httpServer, {
    path: '/socket.io',
    cors: { origin: env.corsOrigins, credentials: true },
    serveClient: false,
  });

  io.use(async (socket, next) => {
    const token = socket.handshake.auth?.token;
    if (!token || typeof token !== 'string') return next(authError('UNAUTHORIZED', 'Authentication required'));
    let payload;
    try {
      payload = verifyAccessToken(token);
    } catch (err) {
      return next(authError(err?.name === 'TokenExpiredError' ? 'TOKEN_EXPIRED' : 'INVALID_TOKEN'));
    }
    try {
      const user = await User.findById(payload.sub).select('name role isActive tokenVersion').lean();
      if (!user) return next(authError('INVALID_TOKEN'));
      if (!user.isActive) return next(authError('ACCOUNT_DISABLED'));
      if ((user.tokenVersion ?? 0) !== payload.tv) return next(authError('SESSION_REVOKED'));
      socket.data.user = { id: String(user._id), role: user.role, name: user.name };
      return next();
    } catch {
      return next(authError('AUTH_FAILED'));
    }
  });

  io.on('connection', (socket) => {
    const { id, role } = socket.data.user;
    socket.join(`user:${id}`);
    socket.join(`role:${role}`);
    socket.emit('session:ready', { userId: id, role });
  });

  return io;
}

export function getIO() {
  return io;
}

/** No-ops when Socket.IO is not running (e.g. in REST-only tests). */
export function emitToUser(userId, event, payload) {
  if (io && userId) io.to(`user:${String(userId)}`).emit(event, payload);
}

export function emitToUsers(userIds, event, payload) {
  if (!io) return;
  const rooms = [...new Set(userIds.filter(Boolean).map((id) => `user:${String(id)}`))];
  if (rooms.length) io.to(rooms).emit(event, payload);
}

export function emitToRole(role, event, payload) {
  if (io) io.to(`role:${role}`).emit(event, payload);
}

/** Phase 5: screen/gateway status and delivery events go to everyone who monitors screens. */
export const MONITOR_ROLES = ['super_admin', 'principal', 'led_operator'];
export function emitToMonitors(event, payload) {
  if (io) io.to(MONITOR_ROLES.map((r) => `role:${r}`)).emit(event, payload);
}

/** Every signed-in user (used for emergency alerts). */
export function emitToAllUsers(event, payload) {
  if (io) io.of('/').emit(event, payload);
}

export async function closeSocket() {
  if (io) {
    await new Promise((resolve) => io.close(() => resolve()));
    io = null;
  }
}
