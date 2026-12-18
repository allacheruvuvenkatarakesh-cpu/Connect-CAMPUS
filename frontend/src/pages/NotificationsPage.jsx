import { Bell, BellOff, CheckCheck, CheckCircle2, Clock, Megaphone, XCircle } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { notificationsApi } from '../api/endpoints.js';
import { Button } from '../components/ui/Form.jsx';
import { EmptyState, ErrorState, LoadingState } from '../components/ui/States.jsx';
import { useToast } from '../components/ui/ToastContext.js';
import { useApi } from '../hooks/useApi.js';
import { useLiveEvent, useRealtime } from '../realtime/RealtimeContext.js';
import { formatCollege } from '../utils/datetime.js';
import { timeAgo } from '../utils/format.js';

const ICONS = {
  announcement_submitted: { icon: Clock, cls: 'bg-amber-50 text-amber-700' },
  announcement_approved: { icon: CheckCircle2, cls: 'bg-emerald-50 text-emerald-700' },
  announcement_ready_to_publish: { icon: Megaphone, cls: 'bg-sky-50 text-sky-700' },
  announcement_rejected: { icon: XCircle, cls: 'bg-red-50 text-red-700' },
};

/** Notification center: full history, unread filter, mark read. Updates live. */
export default function NotificationsPage() {
  const toast = useToast();
  const { setUnreadCount, connected } = useRealtime();
  const [params, setParams] = useSearchParams();
  const unreadOnly = params.get('unread') === 'true';
  const page = Number(params.get('page')) || 1;
  const [busy, setBusy] = useState(false);

  const list = useApi(
    (opts) => notificationsApi.list({ page, limit: 20, unread: unreadOnly ? 'true' : undefined }, opts),
    [page, unreadOnly],
  );
  useLiveEvent('notification:new', () => page === 1 && list.reload());

  // Keep the header bell in sync with the server's count.
  const serverUnread = list.meta?.unreadCount;
  useEffect(() => {
    if (serverUnread !== undefined) setUnreadCount(serverUnread);
  }, [serverUnread, setUnreadCount]);

  const open = async (n) => {
    if (n.isRead) return;
    try {
      await notificationsApi.markRead(n._id);
      list.reload();
    } catch {
      // non-critical
    }
  };

  const readAll = async () => {
    setBusy(true);
    try {
      const { data } = await notificationsApi.markAllRead();
      toast.success(data.updated ? `Marked ${data.updated} as read.` : 'Nothing unread.');
      setUnreadCount(0);
      list.reload();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };

  const setParam = (k, v) => {
    const next = new URLSearchParams(params);
    if (v) next.set(k, v);
    else next.delete(k);
    if (k !== 'page') next.delete('page');
    setParams(next, { replace: true });
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900 sm:text-2xl">Notifications</h1>
          <p className="text-sm text-slate-500">
            {list.meta ? `${list.meta.unreadCount} unread` : ' '} · {connected ? 'live' : 'reconnecting…'}
          </p>
        </div>
        <Button variant="secondary" loading={busy} onClick={readAll} disabled={!list.meta?.unreadCount}>
          <CheckCheck className="h-4 w-4" aria-hidden /> Mark all as read
        </Button>
      </div>

      <div className="flex gap-1 rounded-lg bg-white p-1 ring-1 ring-slate-200" role="tablist">
        {[
          ['', 'All'],
          ['true', 'Unread'],
        ].map(([v, label]) => (
          <button
            key={label}
            type="button"
            role="tab"
            aria-selected={(v === 'true') === unreadOnly}
            onClick={() => setParam('unread', v)}
            className={`flex-1 rounded-md px-3 py-1.5 text-sm font-medium ${(v === 'true') === unreadOnly ? 'bg-navy-900 text-white' : 'text-slate-600 hover:bg-slate-100'}`}
          >
            {label}
          </button>
        ))}
      </div>

      {list.loading && <LoadingState label="Loading notifications…" />}
      {list.error && <ErrorState error={list.error} onRetry={list.reload} />}
      {list.data?.length === 0 && (
        <EmptyState icon={unreadOnly ? BellOff : Bell} title={unreadOnly ? 'No unread notifications' : 'No notifications yet'} description="Approvals, rejections and new submissions show up here." />
      )}

      {list.data?.length > 0 && (
        <ul className="divide-y divide-slate-100 overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-slate-200/70">
          {list.data.map((n) => {
            const meta = ICONS[n.type] || { icon: Bell, cls: 'bg-slate-100 text-slate-600' };
            const Icon = meta.icon;
            const body = (
              <div className={`flex items-start gap-3 p-4 ${n.isRead ? '' : 'bg-navy-50/50'}`}>
                <span className={`rounded-full p-2 ${meta.cls}`}><Icon className="h-4 w-4" aria-hidden /></span>
                <div className="min-w-0 flex-1">
                  <p className={`text-sm ${n.isRead ? 'text-slate-700' : 'font-semibold text-slate-900'}`}>{n.title}</p>
                  {n.message && <p className="text-sm text-slate-600">{n.message}</p>}
                  <p className="mt-0.5 text-xs text-slate-400" title={formatCollege(n.createdAt)}>{timeAgo(n.createdAt)}</p>
                </div>
                {!n.isRead && <span className="mt-2 h-2 w-2 shrink-0 rounded-full bg-navy-600" aria-label="Unread" />}
              </div>
            );
            return (
              <li key={n._id}>
                {n.link ? (
                  <Link to={n.link} onClick={() => open(n)} className="block hover:bg-slate-50">{body}</Link>
                ) : (
                  <button type="button" onClick={() => open(n)} className="block w-full text-left hover:bg-slate-50">{body}</button>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {list.meta && list.meta.totalPages > 1 && (
        <nav className="flex items-center justify-center gap-3 text-sm" aria-label="Pagination">
          <Button variant="secondary" disabled={page <= 1} onClick={() => setParam('page', String(page - 1))}>Previous</Button>
          <span className="text-slate-500">Page {list.meta.page} of {list.meta.totalPages}</span>
          <Button variant="secondary" disabled={page >= list.meta.totalPages} onClick={() => setParam('page', String(page + 1))}>Next</Button>
        </nav>
      )}
    </div>
  );
}
