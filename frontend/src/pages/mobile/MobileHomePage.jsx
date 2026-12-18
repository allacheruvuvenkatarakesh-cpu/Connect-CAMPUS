import { Bell, Bookmark, ChevronRight, ClipboardCheck, MonitorSmartphone, PenSquare, RefreshCw } from 'lucide-react';
import { Link } from 'react-router-dom';
import { mobileApi } from '../../api/endpoints.js';
import { useAuth } from '../../auth/useAuth.js';
import { useLiveEvent } from '../../realtime/RealtimeContext.js';
import { formatWhen } from '../../mobile/i18n.js';
import { useMobile } from '../../mobile/MobileContext.js';
import { CATEGORIES, emergencyMode, initials } from '../../mobile/mobileMeta.js';
import { AnnouncementCard, EmergencyLive, EmergencyUnknown, ErrorBlock, OfflineNotice, SkeletonList, StatusPill, card } from '../../mobile/ui.jsx';
import { useOnlineData } from '../../mobile/useOnlineData.js';

/**
 * Phase 10: mobile dashboard. Emergency alerts are shown ONLY from a fresh server response;
 * the offline copy of this screen never contains them (offlineStore.saveDashboard strips them).
 */
export default function MobileHomePage() {
  const { user } = useAuth();
  const { t, lang, online, store } = useMobile();
  const { data, loading, error, fromCache, cachedAt, reload } = useOnlineData((cfg) => mobileApi.dashboard(cfg), {
    load: () => {
      const c = store.loadDashboard(user._id);
      return c ? { data: c.data, cachedAt: c.cachedAt } : null;
    },
    save: (d) => store.saveDashboard(user._id, d),
  });
  // Live updates: emergencies and new notifications refresh the dashboard immediately.
  useLiveEvent(['emergency:alert', 'emergency:expired', 'emergency:cancelled', 'notification:new'], () => reload());

  const mode = emergencyMode({ online, fromNetwork: !fromCache, servedAt: data?.servedAt });
  const w = data?.widgets || {};

  return (
    <div className="space-y-5">
      {fromCache && <OfflineNotice cachedAt={cachedAt} />}
      {mode === 'live' && data?.emergencies?.length > 0 && <EmergencyLive alerts={data.emergencies} servedAt={data.servedAt} />}
      {mode !== 'live' && !loading && <EmergencyUnknown />}
      {mode === 'live' && !data?.emergencies?.length && (
        <p className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
          <span className="h-2 w-2 rounded-full bg-emerald-500" aria-hidden /> {t('noEmergency')} · {t('checkedAt', { time: formatWhen(data.servedAt, lang) })}
        </p>
      )}

      <section className="flex items-center gap-3">
        <span className="flex h-12 w-12 items-center justify-center rounded-full bg-navy-100 text-base font-bold text-navy-800 dark:bg-sky-500/20 dark:text-sky-300" aria-hidden>
          {initials(user?.name)}
        </span>
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-xl font-bold tracking-tight">{t('hello', { name: user?.name?.split(' ')[0] || '' })}</h1>
          <p className="truncate text-sm text-slate-500 dark:text-slate-400">
            {user?.roleLabel}
            {user?.department?.name ? ` · ${user.department.name}` : ''}
          </p>
        </div>
        <button type="button" onClick={reload} disabled={!online} className="inline-flex h-11 w-11 items-center justify-center rounded-full text-slate-500 active:bg-slate-200 disabled:opacity-40 dark:active:bg-slate-800" aria-label={t('retry')}>
          <RefreshCw className="h-5 w-5" aria-hidden />
        </button>
      </section>

      {error && !data && <ErrorBlock error={error} onRetry={reload} />}
      {loading && !data && <SkeletonList rows={3} />}

      {data && (
        <>
          <section className="grid grid-cols-3 gap-3">
            <Stat to="/m/feed?unread=true" label={t('unreadAnnouncements')} value={data.counts.unreadAnnouncements} />
            <Stat to="/m/saved" label={t('savedCount')} value={data.counts.saved} icon={Bookmark} />
            <Stat to="/m/notifications" label={t('notificationsCount')} value={data.counts.unreadNotifications} icon={Bell} />
          </section>

          <RoleWidgets w={w} t={t} />

          <section>
            <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">{t('browseByCategory')}</h2>
            <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
              {CATEGORIES.filter((c) => c !== 'emergency').map((c) => (
                <Link key={c} to={`/m/feed?category=${c}`} className="inline-flex min-h-11 shrink-0 items-center gap-2 rounded-xl bg-white px-3.5 text-sm font-medium ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-800">
                  {t(`cat_${c}`)}
                  {data.categories?.[c] ? <span className="rounded-full bg-slate-100 px-1.5 text-xs text-slate-600 dark:bg-slate-800 dark:text-slate-300">{data.categories[c]}</span> : null}
                </Link>
              ))}
            </div>
          </section>

          <section>
            <div className="mb-2 flex items-center justify-between">
              <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">{t('latest')}</h2>
              <Link to="/m/feed" className="inline-flex min-h-11 items-center gap-0.5 text-sm font-semibold text-navy-700 dark:text-sky-400">
                {t('seeAll')} <ChevronRight className="h-4 w-4" aria-hidden />
              </Link>
            </div>
            <div className="space-y-3">
              {data.latest.length === 0 && <p className="text-sm text-slate-500">{t('emptyFeed')}</p>}
              {data.latest.map((a) => (
                <AnnouncementCard key={a._id} item={a} fromCache={fromCache} />
              ))}
            </div>
          </section>
        </>
      )}
    </div>
  );
}

function Stat({ to, label, value, icon: Icon }) {
  return (
    <Link to={to} className={`${card} flex min-h-20 flex-col justify-between p-3`}>
      <span className="flex items-center gap-1 text-xs font-medium text-slate-500 dark:text-slate-400">
        {Icon && <Icon className="h-3.5 w-3.5" aria-hidden />}
        {label}
      </span>
      <span className="text-2xl font-bold tabular-nums">{value ?? 0}</span>
    </Link>
  );
}

function RoleWidgets({ w, t }) {
  const items = [];
  if (w.approvals) {
    items.push(
      <WidgetLink key="ap" to="/m/approvals" icon={ClipboardCheck} title={t('approvalsTitle')} tone={w.approvals.pending + w.approvals.emergencyPending > 0 ? 'amber' : 'slate'}>
        {w.approvals.pending} {t('navApprovals').toLowerCase()}
        {w.approvals.emergencyPending ? ` · ${w.approvals.emergencyPending} ${t('cat_emergency').toLowerCase()}` : ''}
      </WidgetLink>,
    );
  }
  if (w.led) {
    items.push(
      <WidgetLink key="led" to="/m/led" icon={MonitorSmartphone} title={t('ledTitle')} tone={w.led.failed24h > 0 ? 'red' : 'slate'}>
        {t('pendingJobs')}: {w.led.pendingJobs} · {t('failedJobs')}: {w.led.failed24h} · {t('gateways')}: {w.led.gatewaysOnline}/{w.led.gatewaysTotal}
        {w.led.simulatorMode ? ` · ${t('simulated')}` : ''}
      </WidgetLink>,
    );
  }
  if (w.mine) {
    const pending = w.mine.pending || 0;
    const rejected = w.mine.rejected || 0;
    items.push(
      <WidgetLink key="mine" to="/m/manage" icon={PenSquare} title={t('manageTitle')} tone={rejected ? 'red' : 'slate'}>
        <span className="inline-flex flex-wrap gap-1.5">
          {['draft', 'pending', 'rejected', 'published'].filter((s) => w.mine[s]).map((s) => (
            <span key={s} className="inline-flex items-center gap-1">
              <StatusPill status={s} /> {w.mine[s]}
            </span>
          ))}
          {!pending && !rejected && !w.mine.draft && !w.mine.published ? '—' : null}
        </span>
      </WidgetLink>,
    );
  }
  if (w.department) {
    items.push(
      <WidgetLink key="dept" to="/m/manage?tab=department" icon={ClipboardCheck} title={t('departmentTab')} tone={w.department.pending ? 'amber' : 'slate'}>
        {w.department.pending} {t('st_pending').toLowerCase()}
      </WidgetLink>,
    );
  }
  return items.length ? <section className="space-y-2">{items}</section> : null;
}

const TONES = {
  slate: 'bg-white ring-slate-200 dark:bg-slate-900 dark:ring-slate-800',
  amber: 'bg-amber-50 ring-amber-200 dark:bg-amber-500/10 dark:ring-amber-500/30',
  red: 'bg-red-50 ring-red-200 dark:bg-red-500/10 dark:ring-red-500/30',
};
function WidgetLink({ to, icon: Icon, title, tone = 'slate', children }) {
  return (
    <Link to={to} className={`flex min-h-16 items-center gap-3 rounded-2xl p-4 ring-1 ${TONES[tone]}`}>
      <Icon className="h-6 w-6 shrink-0 text-navy-700 dark:text-sky-400" aria-hidden />
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-semibold">{title}</span>
        <span className="block text-xs text-slate-600 dark:text-slate-300">{children}</span>
      </span>
      <ChevronRight className="h-5 w-5 text-slate-400" aria-hidden />
    </Link>
  );
}
