import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Run an API call on mount (and whenever `deps` change), with optional polling.
 * Returns { data, meta, error, loading, refreshing, reload }.
 * The fetcher receives { signal } so in-flight requests are cancelled on unmount.
 */
export function useApi(fetcher, deps = [], { pollMs = 0 } = {}) {
  const [state, setState] = useState({ data: null, meta: null, error: null, loading: true, refreshing: false });
  const fetcherRef = useRef(fetcher);
  fetcherRef.current = fetcher;

  const run = useCallback(async (signal, isRefresh = false) => {
    setState((s) => ({ ...s, loading: !isRefresh && s.data === null, refreshing: isRefresh }));
    try {
      const { data, meta } = await fetcherRef.current({ signal });
      if (!signal?.aborted) setState({ data, meta, error: null, loading: false, refreshing: false });
    } catch (error) {
      if (signal?.aborted || error?.code === 'ERR_CANCELED') return;
      setState((s) => ({ ...s, error, loading: false, refreshing: false }));
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    run(controller.signal);
    let timer;
    if (pollMs > 0) timer = setInterval(() => run(controller.signal, true), pollMs);
    return () => {
      controller.abort();
      if (timer) clearInterval(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, pollMs, run]);

  const reload = useCallback(() => run(undefined, true), [run]);
  return { ...state, reload };
}
