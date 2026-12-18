import { Bell, Bookmark, CheckCircle2, CloudOff, Home, MonitorSmartphone, Newspaper, PenSquare, UserRound } from 'lucide-react';
import { Navigate, NavLink, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../../auth/useAuth.js';
import { MobileProvider } from '../../mobile/MobileProvider.jsx';
import { useMobile } from '../../mobile/MobileContext.js';
import { bottomTabs } from '../../mobile/mobileMeta.js';

/**
 * Phase 10: the installable mobile app lives under /m (PWA start URL).
 *   MobileApp   — provider for every /m route (language, theme, offline, push)
 *   MobileGuard — splash while the session is restored, sign-in, first-run language choice
 *   MobileLayout — top bar, offline chip and role-based bottom navigation
 */
export function MobileApp() {
  return (
    <MobileProvider>
      <div className="font-mobile min-h-full bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
        <Outlet />
      </div>
    </MobileProvider>
  );
}

export function Splash() {
  const { t } = useMobile();
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center bg-navy-900 px-8 text-center text-white" role="status" aria-label={t('loading')}>
      <div className="cc-splash flex flex-col items-center">
        <img src="/pwa-192.png" alt="" className="h-20 w-20 rounded-3xl shadow-2xl shadow-black/40" />
        <p className="mt-5 text-2xl font-bold tracking-tight">CampusConnect</p>
        <p className="mt-1 text-sm text-navy-200">{t('tagline')}</p>
      </div>
      <div className="mt-10 h-1 w-24 overflow-hidden rounded-full bg-white/15">
        <div className="h-full w-1/2 animate-pulse rounded-full bg-sky-400" />
      </div>
    </div>
  );
}

export function MobileGuard() {
  const { status, user } = useAuth();
  const { hasChosenLanguage } = useMobile();
  const location = useLocation();
  if (status === 'loading') return <Splash />;
  if (status !== 'authenticated') return <Navigate to="/m/login" replace state={{ from: location }} />;
  if (user?.mustChangePassword) return <Navigate to="/profile" replace state={{ forcePasswordChange: true }} />;
  if (!hasChosenLanguage && location.pathname !== '/m/language') return <Navigate to="/m/language" replace state={{ from: location, firstRun: true }} />;
  return <MobileLayout />;
}

const ICONS = { Home, Newspaper, CheckCircle2, MonitorSmartphone, PenSquare, Bookmark, Bell, UserRound };

function MobileLayout() {
  const { can } = useAuth();
  const { t, online, unread, outboxCount } = useMobile();
  const tabs = bottomTabs(can);
  return (
    <div className="mx-auto flex min-h-dvh max-w-xl flex-col">
      <header className="pt-safe sticky top-0 z-30 bg-navy-900 text-white dark:bg-slate-900">
        <div className="flex h-14 items-center gap-3 px-4">
          <img src="/pwa-192.png" alt="" className="h-8 w-8 rounded-lg" />
          <span className="text-base font-bold tracking-tight">CampusConnect</span>
          {!online && (
            <span className="ml-auto inline-flex items-center gap-1 rounded-full bg-amber-400 px-2.5 py-1 text-xs font-bold text-amber-950" role="status">
              <CloudOff className="h-3.5 w-3.5" aria-hidden /> {t('offline')}
            </span>
          )}
        </div>
        {outboxCount > 0 && <p className="bg-amber-100 px-4 py-1 text-xs text-amber-900">{t('syncPending', { n: outboxCount })}</p>}
      </header>
      <main className="flex-1 px-4 pb-28 pt-4">
        <Outlet />
      </main>
      <nav className="pb-safe fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white/95 backdrop-blur dark:border-slate-800 dark:bg-slate-900/95" aria-label="Main">
        <ul className="mx-auto flex max-w-xl">
          {tabs.map((tab) => {
            const Icon = ICONS[tab.icon];
            return (
              <li key={tab.key} className="flex-1">
                <NavLink
                  to={tab.to}
                  end={tab.to === '/m'}
                  className={({ isActive }) =>
                    `relative flex min-h-16 flex-col items-center justify-center gap-1 text-[11px] font-medium ${isActive ? 'text-navy-900 dark:text-sky-400' : 'text-slate-500 dark:text-slate-400'}`
                  }
                >
                  {({ isActive }) => (
                    <>
                      <Icon className={`h-6 w-6 ${isActive ? 'stroke-[2.4]' : ''}`} aria-hidden />
                      {t(tab.label)}
                      {tab.key === 'alerts' && unread > 0 && (
                        <span className="absolute left-1/2 top-2 ml-2 min-w-5 rounded-full bg-red-600 px-1.5 text-center text-[10px] font-bold leading-5 text-white" aria-label={`${unread} unread`}>
                          {unread > 99 ? '99+' : unread}
                        </span>
                      )}
                    </>
                  )}
                </NavLink>
              </li>
            );
          })}
        </ul>
      </nav>
    </div>
  );
}
