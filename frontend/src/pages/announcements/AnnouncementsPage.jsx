import { CalendarClock, ChevronRight, History, Megaphone, Monitor, Plus, Search, Sparkles, User, Palette } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { announcementsApi } from '../../api/endpoints.js';
import { PERM } from '../../auth/permissions.js';
import { useAuth } from '../../auth/useAuth.js';
import { AnnouncementStatusBadge, CategoryBadge, PriorityBadge } from '../../components/announcements/AnnouncementBadges.jsx';
import { Button, SelectInput, TextInput } from '../../components/ui/Form.jsx';
import { EmptyState, ErrorState, LoadingState } from '../../components/ui/States.jsx';
import { useApi } from '../../hooks/useApi.js';
import { CATEGORIES, SORTS, STATUSES } from '../../utils/announcementMeta.js';
import { formatWindow } from '../../utils/datetime.js';
import { timeAgo } from '../../utils/format.js';

const PAGE_SIZE = 10;

function useDebounced(value, ms = 350) {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}

export default function AnnouncementsPage() {
  const { can } = useAuth();
  const canCreate = can(PERM.ANN_CREATE) || can(PERM.EMERGENCY_CREATE);
  const canAi = can([PERM.AI_USE, PERM.ANN_CREATE]);
  const canFilterMine = can(PERM.ANN_READ_OWN) || can(PERM.EMERGENCY_CREATE);

  // Filters live in the URL so Back/refresh/sharing keep them.
  const [params, setParams] = useSearchParams();
  const status = params.get('status') || '';
  const category = params.get('category') || '';
  const sort = params.get('sort') || 'newest';
  const mine = params.get('mine') === 'true';
  const page = Number(params.get('page')) || 1;
  const [search, setSearch] = useState(params.get('search') || '');
  const debounced = useDebounced(search.trim());

  const setParam = (key, value) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    if (key !== 'page') next.delete('page');
    setParams(next, { replace: true });
  };

  useEffect(() => {
    if ((params.get('search') || '') !== debounced) setParam('search', debounced);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debounced]);

  const stats = useApi((opts) => announcementsApi.stats(opts), []);
  const list = useApi(
    (opts) =>
      announcementsApi.list(
        {
          page,
          limit: PAGE_SIZE,
          sort,
          search: params.get('search') || undefined,
          status: status || undefined,
          category: category || undefined,
          mine: mine ? 'true' : undefined,
        },
        opts,
      ),
    [params.toString()],
  );

  const filtersActive = Boolean(status || category || params.get('search') || mine);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900 sm:text-2xl">Announcements</h1>
          <p className="text-sm text-slate-500">Create, track and review campus announcements</p>
        </div>
        <div className="flex gap-2">
          <Link to="/announcements/history" className="inline-flex items-center gap-1.5 rounded-lg bg-white px-3 py-2.5 text-sm font-medium text-slate-700 ring-1 ring-slate-200 hover:bg-slate-50">
            <History className="h-4 w-4" aria-hidden /> <span className="hidden sm:inline">History</span>
          </Link>
          {canAi && (
            <Link to="/announcements/ai" className="inline-flex items-center gap-1.5 rounded-lg bg-violet-600 px-3 py-2.5 text-sm font-medium text-white hover:bg-violet-700">
              <Sparkles className="h-4 w-4" aria-hidden /> <span className="hidden sm:inline">Create with AI</span>
            </Link>
          )}
          {canCreate && (
            <Link to="/studio" className="inline-flex items-center gap-1.5 rounded-lg bg-white px-3 py-2.5 text-sm font-medium text-slate-700 ring-1 ring-slate-200 hover:bg-slate-50">
              <Palette className="h-4 w-4" aria-hidden /> <span className="hidden sm:inline">Preview Studio</span>
            </Link>
          )}
          {canCreate && (
            <Link to="/announcements/new" className="inline-flex items-center gap-1.5 rounded-lg bg-navy-900 px-4 py-2.5 text-sm font-medium text-white hover:bg-navy-800">
              <Plus className="h-4 w-4" aria-hidden /> New
            </Link>
          )}
        </div>
      </div>

      {/* Status chips with counts (click to filter) */}
      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0" role="tablist" aria-label="Filter by status">
        <button
          type="button"
          role="tab"
          aria-selected={!status}
          onClick={() => setParam('status', '')}
          className={`shrink-0 rounded-full px-3 py-1.5 text-sm font-medium ring-1 ${!status ? 'bg-navy-900 text-white ring-navy-900' : 'bg-white text-slate-600 ring-slate-200'}`}
        >
          All {stats.data ? `(${stats.data.total})` : ''}
        </button>
        {STATUSES.map((s) => (
          <button
            key={s.value}
            type="button"
            role="tab"
            aria-selected={status === s.value}
            onClick={() => setParam('status', status === s.value ? '' : s.value)}
            className={`shrink-0 rounded-full px-3 py-1.5 text-sm font-medium ring-1 ${status === s.value ? 'bg-navy-900 text-white ring-navy-900' : 'bg-white text-slate-600 ring-slate-200'}`}
          >
            {s.label} {stats.data ? `(${stats.data.byStatus[s.value] ?? 0})` : ''}
          </button>
        ))}
      </div>

      <div className="grid gap-2 sm:grid-cols-[1fr_auto_auto]">
        <label className="relative">
          <span className="sr-only">Search announcements</span>
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden />
          <TextInput type="search" maxLength={100} placeholder="Search title or message" value={search} onChange={(e) => setSearch(e.target.value)} className="pl-9" />
        </label>
        <SelectInput aria-label="Filter by category" value={category} onChange={(e) => setParam('category', e.target.value)}>
          <option value="">All categories</option>
          {CATEGORIES.map((c) => (
            <option key={c.value} value={c.value}>{c.label}</option>
          ))}
        </SelectInput>
        <SelectInput aria-label="Sort" value={sort} onChange={(e) => setParam('sort', e.target.value === 'newest' ? '' : e.target.value)}>
          {SORTS.map((s) => (
            <option key={s.value} value={s.value}>{s.label}</option>
          ))}
        </SelectInput>
      </div>

      <div className="flex flex-wrap items-center gap-3 text-sm">
        {canFilterMine && (
          <label className="inline-flex items-center gap-2 text-slate-700">
            <input type="checkbox" className="h-4 w-4 rounded border-slate-300" checked={mine} onChange={(e) => setParam('mine', e.target.checked ? 'true' : '')} />
            Only my announcements
          </label>
        )}
        {filtersActive && (
          <button type="button" className="font-medium text-navy-700 hover:underline" onClick={() => { setSearch(''); setParams({}, { replace: true }); }}>
            Clear filters
          </button>
        )}
        {list.meta && <span className="ml-auto text-slate-500">{list.meta.total} result{list.meta.total === 1 ? '' : 's'}</span>}
      </div>

      {list.loading && <LoadingState label="Loading announcements…" />}
      {list.error && <ErrorState error={list.error} onRetry={list.reload} />}
      {list.data?.length === 0 && (
        <EmptyState
          icon={Megaphone}
          title={filtersActive ? 'No announcements match these filters' : 'No announcements yet'}
          description={filtersActive ? 'Try a different search, status or category.' : canCreate ? 'Create your first announcement to get started.' : 'Published announcements will appear here.'}
        >
          {canCreate && !filtersActive && (
            <Link to="/announcements/new" className="rounded-lg bg-navy-900 px-4 py-2 text-sm font-medium text-white">New announcement</Link>
          )}
        </EmptyState>
      )}

      {list.data?.length > 0 && (
        <ul className="space-y-3">
          {list.data.map((a) => (
            <li key={a._id}>
              <Link
                to={`/announcements/${a._id}`}
                className={`block rounded-2xl bg-white p-4 shadow-sm ring-1 transition hover:ring-navy-200 ${a.isEmergency ? 'ring-red-300' : 'ring-slate-200/70'}`}
              >
                <div className="flex items-start gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <AnnouncementStatusBadge status={a.status} />
                      <CategoryBadge category={a.category} />
                      <PriorityBadge priority={a.priority} />
                    </div>
                    <p className="mt-1.5 truncate font-semibold text-slate-900">{a.title}</p>
                    <p className="line-clamp-2 text-sm text-slate-600">{a.content?.text}</p>
                    <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500">
                      <span className="inline-flex items-center gap-1"><CalendarClock className="h-3.5 w-3.5" aria-hidden />{formatWindow(a.startAt, a.endAt)}</span>
                      <span className="inline-flex items-center gap-1"><Monitor className="h-3.5 w-3.5" aria-hidden />{a.targetScreens?.length ? a.targetScreens.map((s) => s.name).join(', ') : 'No screens'}</span>
                      <span className="inline-flex items-center gap-1"><User className="h-3.5 w-3.5" aria-hidden />{a.createdBy?.name} · {timeAgo(a.updatedAt)}</span>
                    </div>
                  </div>
                  <ChevronRight className="mt-1 h-4 w-4 shrink-0 text-slate-300" aria-hidden />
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
