import { Activity, CheckSquare, ChevronRight, History, MapPin, Monitor, MonitorPlay, Plus, Radio, Search, Send, Square } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { screensApi } from '../api/endpoints.js';
import { PERM } from '../auth/permissions.js';
import { useAuth } from '../auth/useAuth.js';
import { StatCard } from '../components/ui/Card.jsx';
import { EmptyState, ErrorState, LoadingState } from '../components/ui/States.jsx';
import StatusBadge from '../components/ui/StatusBadge.jsx';
import { SCREEN_TYPES, labelOf } from '../display/displayMeta.js';
import { useApi } from '../hooks/useApi.js';
import { useLiveEvent } from '../realtime/RealtimeContext.js';
import { humanize, timeAgo } from '../utils/format.js';

/**
 * LED SCREEN MANAGEMENT DASHBOARD  —  /screens
 * All registered screens with live connectivity, current content, last update, location,
 * controller and gateway status. Operators can multi-select screens and continue to
 * Multiple Screen Control to publish an approved announcement to them.
 */
const STATUS_FILTERS = [
  { value: '', label: 'All' },
  { value: 'online', label: 'Online' },
  { value: 'offline', label: 'Offline' },
  { value: 'unknown', label: 'Unknown' },
];

function useDebounced(value, ms = 300) {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}

export function GatewayChip({ screen }) {
  if (!screen.gateway) return <span className="text-xs text-slate-400">No gateway</span>;
  const gw = screen.gateway;
  const tone = gw.isSimulated ? 'text-violet-700' : gw.status === 'online' ? 'text-emerald-700' : gw.status === 'offline' ? 'text-red-700' : 'text-slate-500';
  return (
    <span className={`inline-flex items-center gap-1 text-xs ${tone}`}>
      <Radio className="h-3 w-3" aria-hidden /> {gw.name} · {gw.isSimulated ? 'simulated' : gw.status}
    </span>
  );
}

export default function ScreensPage() {
  const { can } = useAuth();
  const navigate = useNavigate();
  const [status, setStatus] = useState('');
  const [screenType, setScreenType] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState([]);
  const debouncedSearch = useDebounced(search);
  const canPublish = can(PERM.ANN_PUBLISH);

  useEffect(() => setPage(1), [status, screenType, debouncedSearch]);

  const { data, meta, error, loading, reload } = useApi(
    (opts) => screensApi.list({ status: status || undefined, screenType: screenType || undefined, search: debouncedSearch || undefined, page, limit: 24 }, opts),
    [status, screenType, debouncedSearch, page],
    { pollMs: 30000 },
  );

  // Live: refresh when a screen connects/disconnects, gets content or a delivery changes.
  useLiveEvent(['screen:online', 'screen:offline', 'screen:status', 'gateway:status', 'announcement:published'], () => reload());

  const toggle = (id) => setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));
  const allOnPage = (data || []).map((s) => s._id);
  const allSelected = allOnPage.length > 0 && allOnPage.every((id) => selected.includes(id));

  const counts = (data || []).reduce(
    (acc, s) => {
      acc[s.connectionStatus] = (acc[s.connectionStatus] || 0) + 1;
      if (s.currentContent) acc.showing += 1;
      return acc;
    },
    { online: 0, offline: 0, unknown: 0, showing: 0 },
  );

  return (
    <div className="space-y-4 pb-20 md:pb-0">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900 sm:text-2xl">LED Screen Management</h1>
          <p className="text-sm text-slate-500">Every campus screen, its connection and what it is showing</p>
        </div>
        <div className="flex flex-wrap gap-2 text-sm">
          {can(PERM.SCREENS_MONITOR) && (
            <>
              <Link to="/screens/monitoring" className="inline-flex items-center gap-1.5 rounded-lg bg-white px-3 py-2 font-medium text-slate-700 ring-1 ring-slate-200 hover:bg-slate-50">
                <Activity className="h-4 w-4" aria-hidden /> Monitoring
              </Link>
              <Link to="/screens/history" className="inline-flex items-center gap-1.5 rounded-lg bg-white px-3 py-2 font-medium text-slate-700 ring-1 ring-slate-200 hover:bg-slate-50">
                <History className="h-4 w-4" aria-hidden /> Display history
              </Link>
            </>
          )}
          {can(PERM.SCREENS_MANAGE) && (
            <Link to="/screens/new" className="inline-flex items-center gap-1.5 rounded-lg bg-navy-900 px-3 py-2 font-medium text-white hover:bg-navy-800">
              <Plus className="h-4 w-4" aria-hidden /> Register screen
            </Link>
          )}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatCard label="Screens" value={meta?.total ?? '—'} icon={Monitor} hint="matching filters" />
        <StatCard label="Online" value={counts.online} icon={Activity} tone="green" hint="on this page" />
        <StatCard label="Offline / unknown" value={counts.offline + counts.unknown} icon={Activity} tone="red" hint="on this page" />
        <StatCard label="Showing content" value={counts.showing} icon={MonitorPlay} tone="amber" hint="on this page" />
      </div>

      <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
        <label className="relative flex-1">
          <span className="sr-only">Search screens</span>
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by name, building, location or screen ID"
            className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm outline-none focus:border-navy-500 focus:ring-2 focus:ring-navy-100"
          />
        </label>
        <select value={screenType} onChange={(e) => setScreenType(e.target.value)} className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm" aria-label="Screen type">
          <option value="">All screen types</option>
          {SCREEN_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
        </select>
        <div className="flex gap-1 overflow-x-auto rounded-lg bg-white p-1 ring-1 ring-slate-200" role="tablist" aria-label="Filter by status">
          {STATUS_FILTERS.map((f) => (
            <button
              key={f.value}
              type="button"
              role="tab"
              aria-selected={status === f.value}
              onClick={() => setStatus(f.value)}
              className={`whitespace-nowrap rounded-md px-3 py-1.5 text-sm font-medium ${status === f.value ? 'bg-navy-900 text-white' : 'text-slate-600 hover:bg-slate-100'}`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {canPublish && data?.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-navy-50 px-4 py-2.5 text-sm ring-1 ring-navy-100">
          <button type="button" onClick={() => setSelected(allSelected ? selected.filter((id) => !allOnPage.includes(id)) : [...new Set([...selected, ...allOnPage])])} className="inline-flex items-center gap-1.5 font-medium text-navy-800">
            {allSelected ? <CheckSquare className="h-4 w-4" aria-hidden /> : <Square className="h-4 w-4" aria-hidden />}
            {allSelected ? 'Clear page selection' : 'Select all on page'}
          </button>
          <span className="text-navy-700">{selected.length} selected</span>
          <button
            type="button"
            disabled={!selected.length}
            onClick={() => navigate(`/screens/control?screens=${selected.join(',')}`)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-navy-900 px-3 py-1.5 font-medium text-white disabled:opacity-50"
          >
            <Send className="h-4 w-4" aria-hidden /> Publish approved announcement
          </button>
        </div>
      )}

      {loading && <LoadingState label="Loading screens…" />}
      {error && <ErrorState error={error} onRetry={reload} />}
      {data && data.length === 0 && (
        <EmptyState
          title="No screens found"
          description={search || status || screenType ? 'Try a different search or filter.' : 'Register a screen, or run `npm run seed` in the backend to create the demo screens.'}
          icon={Monitor}
        />
      )}

      {data && data.length > 0 && (
        <ul className="grid gap-3 md:grid-cols-2 2xl:grid-cols-3">
          {data.map((s) => {
            const isSel = selected.includes(s._id);
            return (
              <li key={s._id} className={`rounded-2xl bg-white p-4 shadow-sm ring-1 transition ${isSel ? 'ring-2 ring-navy-500' : 'ring-slate-200/70'}`}>
                <div className="flex items-start gap-3">
                  {canPublish ? (
                    <input type="checkbox" className="mt-1.5" checked={isSel} onChange={() => toggle(s._id)} aria-label={`Select ${s.name}`} />
                  ) : (
                    <span className="rounded-xl bg-navy-50 p-2 text-navy-700"><Monitor className="h-5 w-5" aria-hidden /></span>
                  )}
                  <Link to={`/screens/${s._id}`} className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <p className="truncate font-semibold text-slate-900">{s.name}</p>
                      {s.isDemo && <StatusBadge status="demo" label="Demo" />}
                      <StatusBadge status={s.integrationMode} />
                      {s.displayStatus !== 'active' && <StatusBadge status="connecting" label={humanize(s.displayStatus)} />}
                    </div>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {s.code} · {labelOf(SCREEN_TYPES, s.screenType)} · {s.dimensions?.widthPx}×{s.dimensions?.heightPx}
                    </p>
                    <p className="mt-0.5 flex items-center gap-1 truncate text-xs text-slate-500">
                      <MapPin className="h-3 w-3 shrink-0" aria-hidden />
                      {[s.building, s.location].filter(Boolean).join(' · ') || 'No location set'}
                    </p>
                  </Link>
                  <div className="flex flex-col items-end gap-2">
                    <StatusBadge status={s.connectionStatus} />
                    <ChevronRight className="h-4 w-4 text-slate-300" aria-hidden />
                  </div>
                </div>
                <div className="mt-3 space-y-1 border-t border-slate-100 pt-3 text-xs">
                  <p className="truncate text-slate-700">
                    <span className="text-slate-400">Now showing: </span>
                    {s.currentContent ? (
                      <span className={s.currentContent.isEmergency ? 'font-semibold text-red-700' : 'font-medium'}>{s.currentContent.title}</span>
                    ) : (
                      <span className="text-slate-400">nothing (idle clock)</span>
                    )}
                    {s.nowPlayingCount > 1 && <span className="text-slate-400"> +{s.nowPlayingCount - 1} in rotation</span>}
                    {s.upcomingCount > 0 && <span className="text-slate-400"> · {s.upcomingCount} upcoming</span>}
                  </p>
                  <p className="text-slate-500">
                    Last update: {timeAgo(s.lastContentUpdateAt)} · Controller: {humanize(s.controller?.brand)}
                    {s.controller?.model ? ` ${s.controller.model}` : ''}
                  </p>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <GatewayChip screen={s} />
                    {s.integrationMode === 'simulated' && (
                      <a href={s.displayUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-medium text-navy-700 hover:underline">
                        <MonitorPlay className="h-3.5 w-3.5" aria-hidden /> Open display{s.liveReceivers ? ` (${s.liveReceivers} open)` : ''}
                      </a>
                    )}
                  </div>
                </div>
              </li>
            );
          })}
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
