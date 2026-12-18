import { AlertTriangle, ArrowLeft, CalendarClock, ChevronRight, ClipboardCheck, Monitor, Search, User } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { approvalsApi } from '../../api/endpoints.js';
import { CategoryBadge, PriorityBadge } from '../../components/announcements/AnnouncementBadges.jsx';
import { Button, SelectInput, TextInput } from '../../components/ui/Form.jsx';
import { EmptyState, ErrorState, LoadingState } from '../../components/ui/States.jsx';
import { useApi } from '../../hooks/useApi.js';
import { useLiveEvent } from '../../realtime/RealtimeContext.js';
import { CATEGORIES } from '../../utils/announcementMeta.js';
import { formatWindow } from '../../utils/datetime.js';
import { timeAgo } from '../../utils/format.js';

const SORTS = [
  { value: 'oldest', label: 'Oldest first (fair queue)' },
  { value: 'priority', label: 'Priority (emergency first)' },
  { value: 'newest', label: 'Newest first' },
  { value: 'start_asc', label: 'Starts soonest' },
];

export default function PendingApprovalsPage() {
  const [params, setParams] = useSearchParams();
  const page = Number(params.get('page')) || 1;
  const sort = params.get('sort') || 'oldest';
  const category = params.get('category') || '';
  const emergency = params.get('emergency') === 'true';
  const [search, setSearch] = useState(params.get('search') || '');

  const setParam = (k, v) => {
    const next = new URLSearchParams(params);
    if (v) next.set(k, v);
    else next.delete(k);
    if (k !== 'page') next.delete('page');
    setParams(next, { replace: true });
  };

  useEffect(() => {
    const t = setTimeout(() => {
      if ((params.get('search') || '') !== search.trim()) setParam('search', search.trim());
    }, 350);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search]);

  const list = useApi(
    (opts) =>
      approvalsApi.pending(
        {
          page,
          limit: 10,
          sort,
          category: category || undefined,
          emergency: emergency ? 'true' : undefined,
          search: params.get('search') || undefined,
        },
        opts,
      ),
    [params.toString()],
  );
  useLiveEvent(['announcement:submitted', 'announcement:approved', 'announcement:rejected'], () => list.reload());

  return (
    <div className="space-y-4">
      <Link to="/approvals" className="inline-flex items-center gap-1 text-sm font-medium text-navy-700 hover:underline">
        <ArrowLeft className="h-4 w-4" aria-hidden /> Approvals dashboard
      </Link>
      <div>
        <h1 className="text-xl font-bold text-slate-900 sm:text-2xl">Pending approvals</h1>
        <p className="text-sm text-slate-500">{list.meta ? `${list.meta.total} waiting for review` : 'Announcements waiting for your decision'}</p>
      </div>

      <div className="grid gap-2 sm:grid-cols-[1fr_auto_auto]">
        <label className="relative">
          <span className="sr-only">Search pending</span>
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden />
          <TextInput type="search" placeholder="Search title or message" value={search} onChange={(e) => setSearch(e.target.value)} className="pl-9" />
        </label>
        <SelectInput aria-label="Category" value={category} onChange={(e) => setParam('category', e.target.value)}>
          <option value="">All categories</option>
          {CATEGORIES.map((c) => (
            <option key={c.value} value={c.value}>{c.label}</option>
          ))}
        </SelectInput>
        <SelectInput aria-label="Sort" value={sort} onChange={(e) => setParam('sort', e.target.value === 'oldest' ? '' : e.target.value)}>
          {SORTS.map((s) => (
            <option key={s.value} value={s.value}>{s.label}</option>
          ))}
        </SelectInput>
      </div>
      <label className="inline-flex items-center gap-2 text-sm text-slate-700">
        <input type="checkbox" className="h-4 w-4 rounded border-slate-300" checked={emergency} onChange={(e) => setParam('emergency', e.target.checked ? 'true' : '')} />
        Emergency alerts only
      </label>

      {list.loading && <LoadingState label="Loading queue…" />}
      {list.error && <ErrorState error={list.error} onRetry={list.reload} />}
      {list.data?.length === 0 && (
        <EmptyState icon={ClipboardCheck} title="Nothing waiting" description="New submissions appear here automatically." />
      )}

      {list.data?.length > 0 && (
        <ul className="space-y-3">
          {list.data.map((a) => (
            <li key={a._id}>
              <Link
                to={`/approvals/${a._id}`}
                className={`block rounded-2xl bg-white p-4 shadow-sm ring-1 transition hover:ring-navy-300 ${a.isEmergency ? 'ring-2 ring-red-400' : 'ring-slate-200/70'}`}
              >
                <div className="flex items-start gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {a.isEmergency && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-red-600 px-2 py-0.5 text-xs font-bold text-white">
                          <AlertTriangle className="h-3 w-3" aria-hidden /> Needs authorisation
                        </span>
                      )}
                      <CategoryBadge category={a.category} />
                      <PriorityBadge priority={a.priority} />
                    </div>
                    <p className="mt-1.5 truncate font-semibold text-slate-900">{a.title}</p>
                    <p className="line-clamp-2 text-sm text-slate-600">{a.content?.text}</p>
                    <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500">
                      <span className="inline-flex items-center gap-1"><User className="h-3.5 w-3.5" aria-hidden />{a.createdBy?.name} · {timeAgo(a.submittedAt)}</span>
                      <span className="inline-flex items-center gap-1"><CalendarClock className="h-3.5 w-3.5" aria-hidden />{formatWindow(a.startAt, a.endAt)}</span>
                      <span className="inline-flex items-center gap-1"><Monitor className="h-3.5 w-3.5" aria-hidden />{a.targetScreens?.map((s) => s.name).join(', ')}</span>
                    </div>
                    {!a.actions?.canApprove && <p className="mt-2 text-xs font-medium text-amber-700">You cannot review this one (e.g. you submitted it).</p>}
                  </div>
                  <span className="hidden shrink-0 items-center gap-1 rounded-lg bg-navy-900 px-3 py-1.5 text-xs font-medium text-white sm:inline-flex">
                    Review <ChevronRight className="h-3.5 w-3.5" aria-hidden />
                  </span>
                  <ChevronRight className="h-4 w-4 shrink-0 text-slate-300 sm:hidden" aria-hidden />
                </div>
              </Link>
            </li>
          ))}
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
