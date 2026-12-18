import { useCallback, useEffect, useMemo, useState } from 'react';
import { refreshSession } from '../api/client.js';
import { authApi } from '../api/endpoints.js';
import { AuthContext } from './AuthContext.js';
import { SESSION_EXPIRED_EVENT, tokenStore } from './tokenStore.js';

const EXPIRY_MESSAGES = {
  ACCOUNT_DISABLED: 'Your account has been disabled. Please contact the administrator.',
  SESSION_REVOKED: 'You were signed out because your account details changed. Please sign in again.',
  REFRESH_TOKEN_REUSED: 'You were signed out for security reasons. Please sign in again.',
};

/**
 * Phase 10: a copy of the signed-in PROFILE (name, role, permissions — never a token) so the
 * installed app can open offline and show the announcements saved on this phone. It grants no
 * access: every API call still needs a session, which is renewed when the phone is back online.
 * Removed on sign-out and whenever the session ends.
 */
const OFFLINE_PROFILE = 'cc.session.profile';
const offlineProfile = {
  save(user) {
    try {
      const { _id, name, email, role, roleLabel, department, permissions, preferredLanguage, mustChangePassword } = user || {};
      window.localStorage.setItem(OFFLINE_PROFILE, JSON.stringify({ _id, name, email, role, roleLabel, department, permissions, preferredLanguage, mustChangePassword }));
    } catch {
      // storage unavailable: offline start is simply not possible
    }
  },
  load() {
    try {
      return JSON.parse(window.localStorage.getItem(OFFLINE_PROFILE) || 'null');
    } catch {
      return null;
    }
  },
  clear() {
    try {
      window.localStorage.removeItem(OFFLINE_PROFILE);
    } catch {
      // ignore
    }
  },
};
const isNetworkError = (err) => err?.code === 'NETWORK_ERROR' || err?.code === 'TIMEOUT';

export function AuthProvider({ children }) {
  const [status, setStatus] = useState('loading');
  const [user, setUser] = useState(null);
  const [sessionMessage, setSessionMessage] = useState('');
  // Phase 10: true while the app runs from the offline profile (no live session yet).
  const [offlineSession, setOfflineSession] = useState(false);

  const applySession = useCallback((session) => {
    tokenStore.set(session.accessToken);
    setUser(session.user);
    setStatus('authenticated');
    setSessionMessage('');
    setOfflineSession(false);
    offlineProfile.save(session.user);
  }, []);

  const clearSession = useCallback((message = '') => {
    tokenStore.clear();
    setUser(null);
    setStatus('anonymous');
    setSessionMessage(message);
    setOfflineSession(false);
    offlineProfile.clear();
  }, []);

  // On first load, try to resume the session from the httpOnly refresh cookie.
  // Offline (network error) with a saved profile: open in offline mode instead of signing out.
  useEffect(() => {
    let cancelled = false;
    refreshSession()
      .then((session) => !cancelled && applySession(session))
      .catch((err) => {
        if (cancelled) return;
        const saved = isNetworkError(err) ? offlineProfile.load() : null;
        if (saved?._id) {
          setUser(saved);
          setStatus('authenticated');
          setOfflineSession(true);
        } else clearSession();
      });
    return () => {
      cancelled = true;
    };
  }, [applySession, clearSession]);

  // Back online after an offline start: renew the real session (or sign out if it has ended).
  useEffect(() => {
    if (!offlineSession) return undefined;
    const renew = () =>
      refreshSession()
        .then(applySession)
        .catch((err) => {
          if (!isNetworkError(err)) clearSession('Your session has expired. Please sign in again.');
        });
    window.addEventListener('online', renew);
    if (navigator.onLine) renew();
    // Phones on Wi-Fi without internet never fire "online": keep trying quietly.
    const timer = setInterval(renew, 30_000);
    return () => {
      window.removeEventListener('online', renew);
      clearInterval(timer);
    };
  }, [offlineSession, applySession, clearSession]);

  // The API client fires this when a session can no longer be renewed.
  useEffect(() => {
    const onExpired = (e) => {
      clearSession(EXPIRY_MESSAGES[e.detail?.reason] || 'Your session has expired. Please sign in again.');
    };
    window.addEventListener(SESSION_EXPIRED_EVENT, onExpired);
    return () => window.removeEventListener(SESSION_EXPIRED_EVENT, onExpired);
  }, [clearSession]);

  const login = useCallback(
    async (email, password) => {
      const { data } = await authApi.login(email, password); // throws normalised error
      applySession(data);
      return data.user;
    },
    [applySession],
  );

  /** Phase 10: stop pushes to this phone and delete this user's offline copies before signing out. */
  const forgetDevice = useCallback(async () => {
    try {
      const [{ unregisterOnLogout }, { browserStorage, createOfflineStore }] = await Promise.all([
        import('../mobile/pushClient.js'),
        import('../mobile/offlineStore.js'),
      ]);
      await unregisterOnLogout();
      if (user?._id) createOfflineStore(browserStorage()).clearUser(user._id);
    } catch {
      // never block signing out
    }
  }, [user]);

  const logout = useCallback(async () => {
    await forgetDevice();
    try {
      await authApi.logout();
    } catch {
      // Even if the server is unreachable, forget the session locally.
    }
    clearSession('You have been signed out.');
  }, [clearSession, forgetDevice]);

  const logoutAll = useCallback(async () => {
    await forgetDevice();
    await authApi.logoutAll();
    clearSession('You have been signed out on all devices.');
  }, [clearSession, forgetDevice]);

  const can = useCallback(
    (perm) => {
      if (!user?.permissions) return false;
      const list = Array.isArray(perm) ? perm : [perm];
      return list.every((p) => user.permissions.includes(p));
    },
    [user],
  );

  const value = useMemo(
    () => ({ status, user, sessionMessage, login, logout, logoutAll, setUser, applySession, can, offlineSession }),
    [status, user, sessionMessage, login, logout, logoutAll, applySession, can, offlineSession],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
