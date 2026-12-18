import { ArrowLeft, History, Search } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { emergencyApi } from '../../api/endpoints.js';
import { EmergencyStatusBadge, SeverityBadge } from '../../components/emergency/AlertBits.jsx';
import { EmptyState, ErrorState, LoadingState } from '../../components/ui/States.jsx';
import { useApi } from '../../hooks/useApi.js';
import { EMERGENCY_STATUS, SEVERITY, SEVERITY_ORDER } from '../../schedules/scheduleMeta.js';
import { formatDateTime } from '../../utils/format.js';

/**
 * ALERT HISTORY  —  /emergency/history
 * Every emergency alert ever created (read-only), filterable by status, severity, title and date.
 */
export default function AlertHistoryPage() {
  const [status, setStatus] = useState('');
  const [severity, setSeverity] = useState('');
  const [search, setSearch] = useState('');
  const [q, setQ] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [page, setPage] = useState(1);
  useEffect(() => {
    const t = setTimeout(() => setQ(search.trim()), 300);
    return () => clearTimeout(t);
  }, [search]);
  useEffect(() => setPage(1), [status, severity, q, from, to]);

  const { data, meta, error, loading, reload } = useApi(
    (opts) => emergencyApi.list({ status: status || undefined, severity: severity || undefined, search: q || undefined, from: from || undefined, to: to || undefined, page, limit: 20 }, opts),
    [status, severity, q, from, to, page],
  );
  const sel = 'rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm';

  return (
    <div className="space-y-4 pb-20 md:pb-0">
      <Link to="/emergency" className="inline-flex items-center gap-1 text-sm font-medium text-navy-700 hover:underline">
        <ArrowLeft className="h-4 w-4" aria-hidden /> Emergency alerts
      </Link>
      <h1 className="text-xl font-bold text-slate-900 sm:text-2xl">Alert history</h1>

      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
        <label className="relative sm:col-span-2 lg:col-span-1">
          <span className="sr-only">Search title</span>
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden />
          <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search title" className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm" />
        </label>
        <select className={sel} value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Status">
          <option value="">All statuses</option>
          {Object.entries(EMERGENCY_STATUS).map(([k, m]) => <option key={k} value={k}>{m.label}</option>)}
        </select>
        <select className={sel} value={severity} onChange={(e) => setSeverity(e.target.value)} aria-label="Severity">
          <option value="">All severities</option>
          {SEVERITY_ORDER.map((sv) => <option key={sv} value={sv}>{SEVERITY[sv].label}</option>)}
        </select>
        <input type="date" className={sel} value={from} onChange={(e) => setFrom(e.target.value)} aria-label="From date" />
        <input type="date" className={sel} value={to} onChange={(e) => setTo(e.target.value)} aria-label="To date" />
      </div>

      {loading && <LoadingState label="Loading history…" />}
      {error && <ErrorState error={error} onRetry={reload} />}
      {data?.length === 0 && <EmptyState title="No alerts" description="No emergency alert matches these filters." icon={History} />}
      {data?.length > 0 && (
        <ul className="divide-y divide-slate-100 rounded-2xl bg-white shadow-sm ring-1 ring-slate-200/70">
          {data.map((a) => (
            <li key={a._id}>
              <Link to={`/emergency/${a._id}`} className="block px-4 py-3 hover:bg-slate-50">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="flex min-w-0 items-center gap-2">
                    <SeverityBadge severity={a.severity} />
                    <span className="truncate font-medium text-slate-900">{a.title}</span>
                  </span>
                  <EmergencyStatusBadge status={a.status} />
                </div>
                <p className="mt-0.5 truncate text-xs text-slate-500">
                  {formatDateTime(a.createdAt)} · {a.createdBy?.name}
                  {a.approvedBy ? ` · authorised by ${a.approvedBy.name}` : ''} · {a.targetScreens.length} screen(s)
                  {a.cancelReason ? ` · cancelled: ${a.cancelReason}` : ''}
                  {a.rejectionReason ? ` · rejected: ${a.rejectionReason}` : ''}
                </p>
              </Link>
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
