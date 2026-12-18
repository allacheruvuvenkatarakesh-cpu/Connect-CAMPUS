import { ArrowLeft, ChevronDown, ChevronUp, History, RotateCcw, Search } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { displayApi, screensApi } from '../../api/endpoints.js';
import { PERM } from '../../auth/permissions.js';
import { useAuth } from '../../auth/useAuth.js';
import DeliveryBadge from '../../components/led/DeliveryBadge.jsx';
import { EmptyState, ErrorState, LoadingState } from '../../components/ui/States.jsx';
import { useToast } from '../../components/ui/ToastContext.js';
import { DELIVERY_STATES } from '../../display/displayMeta.js';
import { useApi } from '../../hooks/useApi.js';
import { useLiveEvent } from '../../realtime/RealtimeContext.js';
import { formatDateTime, humanize } from '../../utils/format.js';

/**
 * DISPLAY HISTORY  —  /screens/history?screen=<id>
 * Every publishing attempt per screen with its full, append-only state trail
 * (queued → gateway received → controller accepted → display confirmed / failed / unknown).
 * Read-only: history cannot be edited from the UI or the API.
 */
export default function DisplayHistoryPage() {
  const { can } = useAuth();
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const screen = params.get('screen') || '';
  const [state, setState] = useState('');
  const [simulated, setSimulated] = useState('');
  const [search, setSearch] = useState('');
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState(null);

  useEffect(() => {
    const t = setTimeout(() => setQ(search.trim()), 300);
    return () => clearTimeout(t);
  }, [search]);
  useEffect(() => setPage(1), [screen, state, simulated, q]);

  const screens = useApi((opts) => screensApi.list({ limit: 100 }, opts), []);
  const { data, meta, error, loading, reload } = useApi(
    (opts) => displayApi.deliveries({ screen: screen || undefined, state: state || undefined, simulated: simulated || undefined, search: q || undefined, page, limit: 20 }, opts),
    [screen, state, simulated, q, page],
  );
  useLiveEvent('delivery:update', () => reload());

  const retry = async (d) => {
    try {
      await displayApi.retry(d._id);
      toast.success('Retry started.');
      reload();
    } catch (err) {
      toast.error(err.message);
    }
  };

  const selectCls = 'rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm';

  return (
    <div className="space-y-4 pb-20 md:pb-0">
      <Link to="/screens" className="inline-flex items-center gap-1 text-sm font-medium text-navy-700 hover:underline">
        <ArrowLeft className="h-4 w-4" aria-hidden /> LED screens
      </Link>
      <div>
        <h1 className="text-xl font-bold text-slate-900 sm:text-2xl">Display History</h1>
        <p className="text-sm text-slate-500">Every publishing attempt and what each screen reported</p>
      </div>

      <div className="flex flex-col gap-2 lg:flex-row">
        <label className="relative flex-1">
          <span className="sr-only">Search by announcement title</span>
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden />
          <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search announcement title" className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm" />
        </label>
        <select className={selectCls} value={screen} onChange={(e) => setParams(e.target.value ? { screen: e.target.value } : {})} aria-label="Screen">
          <option value="">All screens</option>
          {(screens.data || []).map((s) => <option key={s._id} value={s._id}>{s.name}</option>)}
        </select>
        <select className={selectCls} value={state} onChange={(e) => setState(e.target.value)} aria-label="State">
          <option value="">All states</option>
          {Object.entries(DELIVERY_STATES).map(([v, m]) => <option key={v} value={v}>{m.label}</option>)}
        </select>
        <select className={selectCls} value={simulated} onChange={(e) => setSimulated(e.target.value)} aria-label="Simulated or physical">
          <option value="">Simulated & physical</option>
          <option value="true">Simulated only</option>
          <option value="false">Physical only</option>
        </select>
      </div>

      {loading && <LoadingState label="Loading history…" />}
      {error && <ErrorState error={error} onRetry={reload} />}
      {data?.length === 0 && <EmptyState title="No publishing attempts" description="Nothing has been published with these filters." icon={History} />}

      {data?.length > 0 && (
        <ul className="divide-y divide-slate-100 rounded-2xl bg-white shadow-sm ring-1 ring-slate-200/70">
          {data.map((d) => (
            <li key={d._id} className="px-4 py-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-slate-900">
                    <Link to={`/announcements/${d.announcement?._id}`} className="hover:underline">{d.announcement?.title}</Link>
                    <span className="text-slate-400"> → </span>
                    <Link to={`/screens/${d.screen?._id}`} className="hover:underline">{d.screen?.name || 'screen'}</Link>
                  </p>
                  <p className="text-xs text-slate-500">
                    {formatDateTime(d.createdAt)} · {d.initiatedBy?.name || 'system'} · {humanize(d.trigger)} · adapter {d.adapter}
                    {d.retryCount ? ` · ${d.retryCount} retr${d.retryCount === 1 ? 'y' : 'ies'}` : ''}
                  </p>
                  {d.errorMessage && <p className="text-xs text-red-700">{d.errorCode}: {d.errorMessage}</p>}
                </div>
                <div className="flex items-center gap-2">
                  <DeliveryBadge state={d.state} label={d.stateLabel} isSimulated={d.isSimulated} />
                  {can(PERM.ANN_PUBLISH) && (d.state === 'failed' || d.state === 'unknown') && (
                    <button type="button" onClick={() => retry(d)} className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-navy-700 ring-1 ring-navy-200 hover:bg-navy-50">
                      <RotateCcw className="h-3 w-3" aria-hidden /> Retry
                    </button>
                  )}
                  <button type="button" onClick={() => setOpen(open === d._id ? null : d._id)} className="rounded p-1 text-slate-400 hover:text-slate-600" aria-expanded={open === d._id} aria-label="Show state history">
                    {open === d._id ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                  </button>
                </div>
              </div>
              {open === d._id && (
                <ol className="mt-3 space-y-1.5 border-l-2 border-slate-200 pl-4 text-xs">
                  {d.history.map((h, i) => (
                    <li key={i}>
                      <span className="font-medium text-slate-700">{h.label}</span>
                      <span className="text-slate-400"> · {formatDateTime(h.at)}</span>
                      {h.detail && <span className="block text-slate-500">{h.detail}</span>}
                    </li>
                  ))}
                </ol>
              )}
            </li>
          ))}
        </ul>
      )}

      {meta && meta.totalPages > 1 && (
        <nav className="flex items-center justify-center gap-3 text-sm" aria-label="Pagination">
          <button type="button" disabled={page <= 1} onClick={() => setPage((p) => p - 1)} className="rounded-lg bg-white px-3 py-1.5 ring-1 ring-slate-200 disabled:opacity-50">Previous</button>
          <span className="text-slate-500">Page {meta.page} of {meta.totalPages}</span>
          <button type="button" disabled={page >= meta.totalPages} onClick={() => setPage((p) => p + 1)} className="rounded-lg bg-white px-3 py-1.5 ring-1 ring-slate-200 disabled:opacity-50">Next</button>
        </nav>
      )}
    </div>
  );
}
