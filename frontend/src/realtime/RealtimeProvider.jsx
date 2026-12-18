import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { io } from 'socket.io-client';
import { refreshSession } from '../api/client.js';
import { notificationsApi } from '../api/endpoints.js';
import { notifySessionExpired, tokenStore } from '../auth/tokenStore.js';
import { useAuth } from '../auth/useAuth.js';
import { useToast } from '../components/ui/ToastContext.js';
import { RealtimeContext } from './RealtimeContext.js';
import { socketUrl } from './socketUrl.js';

const SESSION_DEAD = new Set(['SESSION_REVOKED', 'ACCOUNT_DISABLED', 'INVALID_TOKEN']);

export function RealtimeProvider({ children }) {
  const { status, offlineSession } = useAuth();
  const toast = useToast();
  const [connected, setConnected] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const socketRef = useRef(null);
  const listeners = useRef(new Map()); // event → Set<handler>

  const dispatch = useCallback((event, payload) => {
    for (const h of listeners.current.get(event) || []) {
      try {
        h(payload);
      } catch (err) {
        console.error('[realtime] handler failed', event, err);
      }
    }
  }, []);

  const subscribe = useCallback((event, handler) => {
    if (!listeners.current.has(event)) listeners.current.set(event, new Set());
    listeners.current.get(event).add(handler);
    return () => listeners.current.get(event)?.delete(handler);
  }, []);

  useEffect(() => {
    // Phase 10: an offline start has no session yet — connect once it has been renewed.
    if (status !== 'authenticated' || offlineSession) return undefined;

    // Initial unread count (REST); live updates come over the socket.
    notificationsApi.unreadCount().then(({ data }) => setUnreadCount(data.unread)).catch(() => {});

    const socket = io(socketUrl(), {
      path: '/socket.io',
      // A function, so every (re)connection sends the CURRENT access token.
      auth: (cb) => cb({ token: tokenStore.get() }),
      withCredentials: true,
      reconnectionDelayMax: 10000,
    });
    socketRef.current = socket;

    socket.on('connect', () => setConnected(true));
    socket.on('disconnect', () => setConnected(false));
    socket.on('connect_error', async (err) => {
      setConnected(false);
      const code = err?.data?.code;
      if (code === 'TOKEN_EXPIRED') {
        try {
          await refreshSession();
          socket.connect();
        } catch {
          notifySessionExpired('TOKEN_EXPIRED');
        }
      } else if (SESSION_DEAD.has(code)) {
        notifySessionExpired(code);
      }
    });

    socket.on('notification:new', (n) => {
      setUnreadCount((c) => c + 1);
      if (n.type === 'announcement_rejected') toast.error(n.title + (n.message ? `: ${n.message}` : ''));
      else toast.success(n.title);
      dispatch('notification:new', n);
    });
    for (const event of [
      'announcement:submitted',
      'announcement:approved',
      'announcement:rejected',
      // Phase 5: screens, publishing and gateways (sent to monitors/operators/publishers)
      'announcement:published',
      'delivery:update',
      'screen:online',
      'screen:offline',
      'screen:status',
      'gateway:status',
      // Phase 6: scheduling and emergency alerts
      'schedule:created',
      'schedule:updated',
      'schedule:activated',
      'schedule:expired',
      'schedule:failed',
      'schedule:cancelled',
      'emergency:created',
      'emergency:approved',
      'emergency:rejected',
      'emergency:activated',
      'emergency:expired',
      'emergency:cancelled',
    ]) {
      socket.on(event, (payload) => dispatch(event, payload));
    }
    socket.on('emergency:published', (payload) => {
      if (payload.status === 'scheduled') toast.success(`Emergency alert scheduled: ${payload.title}`);
      dispatch('emergency:published', payload);
    });
    socket.on('emergency:alert', (payload) => {
      toast.error(`EMERGENCY: ${payload.title}${payload.text ? ` — ${payload.text}` : ''}`);
      dispatch('emergency:alert', payload);
    });

    return () => {
      socket.removeAllListeners();
      socket.disconnect();
      socketRef.current = null;
      setConnected(false);
    };
  }, [status, offlineSession, dispatch, toast]);

  const value = useMemo(() => ({ connected, unreadCount, setUnreadCount, subscribe }), [connected, unreadCount, subscribe]);
  return <RealtimeContext.Provider value={value}>{children}</RealtimeContext.Provider>;
}
