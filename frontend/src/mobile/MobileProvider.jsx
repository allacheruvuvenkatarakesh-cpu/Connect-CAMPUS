import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { mobileApi, notificationsApi } from '../api/endpoints.js';
import { useAuth } from '../auth/useAuth.js';
import { useToast } from '../components/ui/ToastContext.js';
import { useRealtime } from '../realtime/RealtimeContext.js';
import { translate } from './i18n.js';
import { MobileContext } from './MobileContext.js';
import { browserStorage, createOfflineStore } from './offlineStore.js';
import { resyncPush } from './pushClient.js';

const LANG_KEY = 'cc.m.lang';
const THEME_KEY = 'cc.m.theme';
const getLocal = (k) => {
  try {
    return window.localStorage.getItem(k);
  } catch {
    return null;
  }
};
const setLocal = (k, v) => {
  try {
    window.localStorage.setItem(k, v);
  } catch {
    // storage unavailable
  }
};

export function MobileProvider({ children }) {
  const { user, status } = useAuth();
  const { setUnreadCount, unreadCount } = useRealtime();
  const toast = useToast();
  const store = useMemo(() => createOfflineStore(browserStorage()), []);
  const userId = user?._id;

  // ---- language (device choice first, then the account's saved preference)
  const [lang, setLangState] = useState(() => getLocal(LANG_KEY) || 'en');
  const [hasChosenLanguage, setChosen] = useState(() => Boolean(getLocal(LANG_KEY)));
  useEffect(() => {
    if (!getLocal(LANG_KEY) && user?.preferredLanguage) setLangState(user.preferredLanguage);
  }, [user?.preferredLanguage]);
  const setLang = useCallback(
    (code) => {
      setLangState(code);
      setLocal(LANG_KEY, code);
      setChosen(true);
      if (status === 'authenticated') notificationsApi.updatePreferences({ language: code }).catch(() => {});
    },
    [status],
  );
  useEffect(() => {
    const prev = document.documentElement.lang;
    document.documentElement.lang = lang === 'te' ? 'te' : 'en';
    return () => {
      document.documentElement.lang = prev || 'en';
    };
  }, [lang]);
  const t = useCallback((key, vars) => translate(lang, key, vars), [lang]);

  // ---- theme (light / dark / phone setting); only the mobile app uses dark styles
  const [theme, setThemeState] = useState(() => getLocal(THEME_KEY) || 'system');
  const [systemDark, setSystemDark] = useState(() => window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false);
  useEffect(() => {
    const mq = window.matchMedia?.('(prefers-color-scheme: dark)');
    if (!mq) return undefined;
    const on = (e) => setSystemDark(e.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  const dark = theme === 'dark' || (theme === 'system' && systemDark);
  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('dark', dark);
    const meta = document.querySelector('meta[name="theme-color"]');
    const before = meta?.getAttribute('content');
    meta?.setAttribute('content', dark ? '#020617' : '#0B1F4B');
    return () => {
      root.classList.remove('dark');
      if (meta && before) meta.setAttribute('content', before);
    };
  }, [dark]);
  const setTheme = useCallback((v) => {
    setThemeState(v);
    setLocal(THEME_KEY, v);
  }, []);

  // ---- connectivity and offline outbox
  // "online" = the phone reports a connection AND the server answered the last request
  // (on Wi-Fi without internet the phone still says it is online).
  const [deviceOnline, setOnline] = useState(() => navigator.onLine);
  const [reachable, setReachable] = useState(true);
  const online = deviceOnline && reachable;
  const [syncVersion, setSyncVersion] = useState(0);
  const [outboxCount, setOutboxCount] = useState(0);
  useEffect(() => setOutboxCount(store.outbox(userId).length), [store, userId]);

  const syncNow = useCallback(async () => {
    if (!userId || !navigator.onLine) return;
    const pending = store.outbox(userId);
    if (pending.length) {
      try {
        const { data } = await mobileApi.syncStates(pending.map(({ id, read, saved }) => ({ id, ...(read !== undefined ? { read } : {}), ...(saved !== undefined ? { saved } : {}) })));
        // Accepted and permanently refused changes both leave the outbox.
        store.ackChanges(userId, data.results.map((r) => r.id));
      } catch {
        // still offline or server down: keep them for next time
      }
      setOutboxCount(store.outbox(userId).length);
    }
    setSyncVersion((v) => v + 1);
  }, [store, userId]);

  useEffect(() => {
    const up = () => {
      setOnline(true);
      setReachable(true);
      syncNow().then(() => toast.success(translate(lang, 'backOnline')));
    };
    const down = () => setOnline(false);
    window.addEventListener('online', up);
    window.addEventListener('offline', down);
    return () => {
      window.removeEventListener('online', up);
      window.removeEventListener('offline', down);
    };
  }, [syncNow, toast, lang]);

  /** Called by data loaders: false after a network failure, true after a successful response. */
  const markNetwork = useCallback((ok) => setReachable(ok), []);
  const wasReachable = useRef(true);
  useEffect(() => {
    if (reachable && !wasReachable.current) syncNow().then(() => toast.success(translate(lang, 'backOnline')));
    wasReachable.current = reachable;
    if (reachable) return undefined;
    // Server unreachable: try again every 20 s (pages refetch; a success flips back to online).
    const timer = setInterval(() => setSyncVersion((v) => v + 1), 20_000);
    return () => clearInterval(timer);
  }, [reachable, syncNow, toast, lang]);

  // First sync after sign-in (changes made offline in an earlier session).
  useEffect(() => {
    if (userId && navigator.onLine) syncNow();
  }, [userId, syncNow]);

  /** Record a read/saved change: sent now when online, otherwise kept in the outbox. */
  const queueChange = useCallback(
    async (change) => {
      if (navigator.onLine && reachable) {
        try {
          await mobileApi.setState(change.id, { ...(change.read !== undefined ? { read: change.read } : {}), ...(change.saved !== undefined ? { saved: change.saved } : {}) });
          return { synced: true };
        } catch (err) {
          if (err?.code !== 'NETWORK_ERROR' && err?.code !== 'TIMEOUT') throw err;
          setReachable(false);
        }
      }
      store.queueChange(userId, change);
      setOutboxCount(store.outbox(userId).length);
      return { synced: false };
    },
    [store, userId, reachable],
  );

  // ---- unread notification badge (socket + service-worker messages + polling fallback)
  const refreshUnread = useCallback(() => {
    if (status !== 'authenticated' || !navigator.onLine) return;
    notificationsApi.unreadCount().then(({ data }) => setUnreadCount(data.unread)).catch(() => {});
  }, [status, setUnreadCount]);
  useEffect(() => {
    refreshUnread();
    const timer = setInterval(refreshUnread, 60_000);
    const onMsg = (e) => {
      if (e.data?.type === 'cc:push') refreshUnread();
    };
    navigator.serviceWorker?.addEventListener('message', onMsg);
    return () => {
      clearInterval(timer);
      navigator.serviceWorker?.removeEventListener('message', onMsg);
    };
  }, [refreshUnread]);

  // ---- push configuration + keep this phone's registration current
  const [pushConfig, setPushConfig] = useState(null);
  const refreshPushConfig = useCallback(() => {
    if (status !== 'authenticated') return;
    notificationsApi.pushConfig().then(({ data }) => setPushConfig(data)).catch(() => setPushConfig(null));
  }, [status]);
  useEffect(() => refreshPushConfig(), [refreshPushConfig]);
  useEffect(() => {
    if (userId && pushConfig?.enabled) resyncPush({ language: lang, userId }).catch(() => {});
  }, [userId, pushConfig?.enabled, lang]);

  const value = useMemo(
    () => ({ lang, setLang, t, hasChosenLanguage, theme, setTheme, dark, online, markNetwork, store, outboxCount, queueChange, syncNow, syncVersion, pushConfig, refreshPushConfig, unread: unreadCount, refreshUnread }),
    [lang, setLang, t, hasChosenLanguage, theme, setTheme, dark, online, markNetwork, store, outboxCount, queueChange, syncNow, syncVersion, pushConfig, refreshPushConfig, unreadCount, refreshUnread],
  );
  return <MobileContext.Provider value={value}>{children}</MobileContext.Provider>;
}
