import { AlertTriangle, BellRing, CheckCheck, ClipboardCheck, Megaphone, MonitorSmartphone } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { notificationsApi } from '../../api/endpoints.js';
import { useToast } from '../../components/ui/ToastContext.js';
import { useRealtime } from '../../realtime/RealtimeContext.js';
import { formatWhen } from '../../mobile/i18n.js';
import { useMobile } from '../../mobile/MobileContext.js';
import { mobileLinkFor } from '../../mobile/mobileMeta.js';
import { Chip, Empty, ErrorBlock, PageHeader, SkeletonList, Spinner, btnSecondary } from '../../mobile/ui.jsx';
import { useApi } from '../../hooks/useApi.js';

const FILTERS = [
  { key: 'all', label: 'filterAll', params: {} },
  { key: 'unread', label: 'filterUnread', params: { unread: 'true' } },
  { key: 'emergency', label: 'filterEmergency', params: { topic: 'emergency' } },
  { key: 'announcements', label: 'filterAnnouncements', params: { type: 'announcement_new' } },
  { key: 'approvals', label: 'filterApprovals', params: { topic: 'approvals' } },
];
const ICON = { emergency: AlertTriangle, approvals: ClipboardCheck, led_operations: MonitorSmartphone };

/** Phase 10: notification center / history (live data; not stored offline). */
export default function MobileNotificationsPage() {
  const { t, lang, online, refreshUnread } = useMobile();
  const { setUnreadCount } = useRealtime();
  const toast = useToast();
  const navigate = useNavigate();
  const [filter, setFilter] = useState('all');
  const [page, setPage] = useState(1);
  const [items, setItems] = useState([]);
  const active = FILTERS.find((f) => f.key === filter);
  const { data, meta, loading, error, reload } = useApi(({ signal }) => notificationsApi.list({ ...active.params, page, limit: 20 }, { signal }), [filter, page, online]);
  useEffect(() => setPage(1), [filter]);
  useEffect(() => {
    if (data) setItems((prev) => (page === 1 ? data : [...prev, ...data.filter((n) => !prev.some((p) => p._id === n._id))]));
  }, [data, page]);

  const open = async (n) => {
    if (!n.isRead) {
      setItems((list) => list.map((x) => (x._id === n._id ? { ...x, isRead: true } : x)));
      notificationsApi.markRead(n._id).then(refreshUnread).catch(() => {});
    }
    navigate(mobileLinkFor(n.link));
  };
  const readAll = async () => {
    try {
      await notificationsApi.markAllRead();
      setItems((list) => list.map((x) => ({ ...x, isRead: true })));
      setUnreadCount(0);
    } catch (err) {
      toast.error(err?.message || t('errorGeneric'));
    }
  };

  return (
    <div>
      <PageHeader
        title={t('notifications')}
        right={
          <button type="button" onClick={readAll} disabled={!online || !items.some((n) => !n.isRead)} className="inline-flex min-h-11 items-center gap-1.5 rounded-full px-3 text-sm font-semibold text-navy-700 disabled:opacity-40 dark:text-sky-400">
            <CheckCheck className="h-4 w-4" aria-hidden /> {t('markAllRead')}
          </button>
        }
      />
      <div className="no-scrollbar -mx-4 mb-3 flex gap-2 overflow-x-auto px-4 pb-1">
        {FILTERS.map((f) => (
          <Chip key={f.key} active={filter === f.key} onClick={() => setFilter(f.key)}>{t(f.label)}</Chip>
        ))}
      </div>
      {!online && <ErrorBlock error={{ code: 'NETWORK_ERROR' }} onRetry={reload} />}
      {online && loading && !items.length && <SkeletonList />}
      {online && error && !items.length && <ErrorBlock error={error} onRetry={reload} />}
      {online && data && !items.length && <Empty text={t('emptyNotifications')} icon={BellRing} />}
      <ul className="space-y-2">
        {items.map((n) => {
          const emergency = n.topic === 'emergency' || n.priority === 'emergency';
          const Icon = ICON[n.topic] || Megaphone;
          return (
            <li key={n._id}>
              <button
                type="button"
                onClick={() => open(n)}
                className={`flex w-full items-start gap-3 rounded-2xl p-3.5 text-left ring-1 ${
                  emergency ? 'bg-red-50 ring-red-200 dark:bg-red-500/10 dark:ring-red-500/30' : n.isRead ? 'bg-white ring-slate-200/70 dark:bg-slate-900 dark:ring-slate-800' : 'bg-sky-50 ring-sky-200 dark:bg-sky-500/10 dark:ring-sky-500/30'
                }`}
              >
                <span className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${emergency ? 'bg-red-600 text-white' : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'}`} aria-hidden>
                  <Icon className="h-4.5 w-4.5" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className={`block text-[15px] leading-snug ${n.isRead ? 'font-medium' : 'font-bold'}`}>{n.title}</span>
                  {n.message && <span className="mt-0.5 line-clamp-2 block text-sm text-slate-600 dark:text-slate-300">{n.message}</span>}
                  <span className="mt-1 block text-xs text-slate-500 dark:text-slate-400">
                    {formatWhen(n.createdAt, lang)}
                    {n.push?.accepted ? ` · ${t('pushSent', { n: n.push.accepted })}` : ''}
                  </span>
                </span>
                {!n.isRead && <span className="mt-2 h-2.5 w-2.5 shrink-0 rounded-full bg-sky-500" aria-label={t('filterUnread')} />}
              </button>
            </li>
          );
        })}
      </ul>
      {meta && page < meta.totalPages && (
        <button type="button" onClick={() => setPage((p) => p + 1)} disabled={loading} className={`${btnSecondary} mt-4 w-full`}>
          {loading ? t('loading') : t('loadMore')}
        </button>
      )}
    </div>
  );
}

/** /m/n/:id?to=… — where a tapped push notification lands: mark it read, then open its screen. */
export function MobileNotificationOpen() {
  const { id } = useParams();
  const [params] = useSearchParams();
  const { refreshUnread, t } = useMobile();
  const [done, setDone] = useState(false);
  useEffect(() => {
    let cancelled = false;
    notificationsApi
      .markRead(id)
      .catch(() => {})
      .finally(() => {
        if (!cancelled) {
          refreshUnread();
          setDone(true);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [id, refreshUnread]);
  if (!done) return <Spinner label={t('loading')} />;
  return <Navigate to={mobileLinkFor(params.get('to'))} replace />;
}
