import { createContext, useContext, useEffect, useRef } from 'react';

/** { connected, unreadCount, setUnreadCount, subscribe(event, handler) → unsubscribe } */
export const RealtimeContext = createContext(null);

export function useRealtime() {
  const ctx = useContext(RealtimeContext);
  if (!ctx) throw new Error('useRealtime must be used inside <RealtimeProvider>');
  return ctx;
}

/**
 * Run `handler` whenever one of `events` arrives over Socket.IO.
 * The latest handler is always used, so callers need not memoise it.
 */
export function useLiveEvent(events, handler) {
  const { subscribe } = useRealtime();
  const ref = useRef(handler);
  ref.current = handler;
  const key = Array.isArray(events) ? events.join('|') : events;
  useEffect(() => {
    const list = key.split('|');
    const offs = list.map((e) => subscribe(e, (payload) => ref.current(payload, e)));
    return () => offs.forEach((off) => off());
  }, [key, subscribe]);
}
