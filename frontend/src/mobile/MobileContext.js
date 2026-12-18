import { createContext, useContext } from 'react';

/**
 * Phase 10 mobile app context:
 * { lang, setLang, t, theme, setTheme, dark, online, store, outboxCount, queueChange, syncNow,
 *   syncVersion, pushConfig, refreshPushConfig, unread, refreshUnread, hasChosenLanguage }
 */
export const MobileContext = createContext(null);

export function useMobile() {
  const ctx = useContext(MobileContext);
  if (!ctx) throw new Error('useMobile must be used inside <MobileProvider>');
  return ctx;
}
