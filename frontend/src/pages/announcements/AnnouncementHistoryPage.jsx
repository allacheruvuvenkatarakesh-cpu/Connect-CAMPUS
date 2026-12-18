import { ArrowLeft, History } from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import { announcementsApi } from '../../api/endpoints.js';
import { roleLabel } from '../../auth/permissions.js';
import { Button } from '../../components/ui/Form.jsx';
import { EmptyState, ErrorState, LoadingState } from '../../components/ui/States.jsx';
import { useApi } from '../../hooks/useApi.js';
import { HISTORY_LABELS } from '../../utils/announcementMeta.js';
import { formatCollege } from '../../utils/datetime.js';
import { humanize, timeAgo } from '../../utils/format.js';

/** Activity across every announcement the user can see (own drafts for staff; everything for Principal/Admin). */
export default function AnnouncementHistoryPage() {
  const [params, setParams] = useSearchParams();
  const page = Number(params.get('page')) || 1;
  const feed = useApi((opts) => announcementsApi.activity({ page, limit: 20 }, opts), [page]);

  return (
    <div className="space-y-4">
      <Link to="/announcements" className="inline-flex items-center gap-1 text-sm font-medium text-navy-700 hover:underline">
        <ArrowLeft className="h-4 w-4" aria-hidden /> All announcements
      </Link>
      <div>
        <h1 className="text-xl font-bold text-slate-900 sm:text-2xl">Announcement history</h1>
        <p className="text-sm text-slate-500">Every create, edit, submission, deletion and expiry you are allowed to see</p>
      </div>

      {feed.loading && <LoadingState label="Loading history…" />}
      {feed.error && <ErrorState error={feed.error} onRetry={feed.reload} />}
      {feed.data?.length === 0 && <EmptyState icon={History} title="No activity yet" description="Actions on announcements will appear here." />}

      {feed.data?.length > 0 && (
        <ul className="divide-y divide-slate-100 rounded-2xl bg-white shadow-sm ring-1 ring-slate-200/70">
          {feed.data.map((e) => (
            <li key={e.id} className="flex items-start gap-3 p-4">
              <div className="min-w-0 flex-1">
                <p className="text-sm text-slate-800">
                  <span className="font-medium">{e.actor.name}</span>
                  {e.actor.role !== 'system' && <span className="text-slate-500"> ({roleLabel(e.actor.role)})</span>}{' '}
                  <span className="text-slate-600">{(HISTORY_LABELS[e.action] || humanize(e.action)).toLowerCase()}</span>
                </p>
                {e.announcementTitle === '(removed)' ? (
                  <p className="truncate text-sm text-slate-400">(announcement no longer available)</p>
                ) : (
                  <Link to={`/announcements/${e.announcementId}`} className="block truncate text-sm font-medium text-navy-700 hover:underline">
                    {e.announcementTitle}
                  </Link>
                )}
                {e.message && <p className="truncate text-xs text-slate-500">{e.message}</p>}
              </div>
              <time className="shrink-0 text-right text-xs text-slate-400" dateTime={e.at} title={formatCollege(e.at)}>
                {timeAgo(e.at)}
              </time>
            </li>
          ))}
        </ul>
      )}

      {feed.meta && feed.meta.totalPages > 1 && (
        <nav className="flex items-center justify-center gap-3 text-sm" aria-label="Pagination">
          <Button variant="secondary" disabled={page <= 1} onClick={() => setParams({ page: String(page - 1) })}>Previous</Button>
          <span className="text-slate-500">Page {feed.meta.page} of {feed.meta.totalPages}</span>
          <Button variant="secondary" disabled={page >= feed.meta.totalPages} onClick={() => setParams({ page: String(page + 1) })}>Next</Button>
        </nav>
      )}
    </div>
  );
}
