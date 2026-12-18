import { useCallback, useEffect, useRef, useState } from 'react';
import { useMobile } from './MobileContext.js';

/**
 * Load from the server when online; fall back to the offline copy when offline or the server is
 * unreachable. Returns { data, meta, loading, error, fromCache, cachedAt, reload }.
 *   fetcher({ signal }) → { data, meta }       (network)
 *   load()  → { cachedAt, data } | null         (offline copy)
 *   save(data, meta)                           (store a fresh copy)
 * Refetches when the phone comes back online (syncVersion).
 */
export function useOnlineData(fetcher, { load, save, deps = [] } = {}) {
  const { online, syncVersion, markNetwork } = useMobile();
  const [state, setState] = useState({ data: null, meta: null, loading: true, error: null, fromCache: false, cachedAt: null });
  const ref = useRef({ fetcher, load, save, markNetwork });
  ref.current = { fetcher, load, save, markNetwork };

  const run = useCallback(async (signal) => {
    const fromCache = () => {
      const c = ref.current.load?.();
      return c ? { data: c.data, meta: c.meta ?? null, cachedAt: c.cachedAt } : null;
    };
    if (!navigator.onLine) {
      const c = fromCache();
      setState({ data: c?.data ?? null, meta: c?.meta ?? null, loading: false, error: c ? null : { code: 'NETWORK_ERROR', message: 'Offline' }, fromCache: Boolean(c), cachedAt: c?.cachedAt ?? null });
      return;
    }
    setState((s) => ({ ...s, loading: s.data === null, error: null }));
    try {
      const { data, meta } = await ref.current.fetcher({ signal });
      if (signal?.aborted) return;
      ref.current.save?.(data, meta);
      ref.current.markNetwork?.(true);
      setState({ data, meta, loading: false, error: null, fromCache: false, cachedAt: null });
    } catch (error) {
      if (signal?.aborted || error?.code === 'ERR_CANCELED') return;
      const network = error?.code === 'NETWORK_ERROR' || error?.code === 'TIMEOUT';
      if (network) ref.current.markNetwork?.(false);
      const c = network ? fromCache() : null;
      if (c) setState({ data: c.data, meta: c.meta, loading: false, error: null, fromCache: true, cachedAt: c.cachedAt });
      else setState((s) => ({ ...s, loading: false, error }));
    }
  }, []);

  useEffect(() => {
    const ctrl = new AbortController();
    run(ctrl.signal);
    return () => ctrl.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, online, syncVersion, run]);

  const reload = useCallback(() => run(undefined), [run]);
  return { ...state, reload, setData: (fn) => setState((s) => ({ ...s, data: typeof fn === 'function' ? fn(s.data) : fn })) };
}
