import { ArrowLeft, ChevronDown, History } from 'lucide-react';
import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { erpApi } from '../../api/endpoints.js';
import { MockTag, RunStatusBadge } from '../../components/erp/ErpBits.jsx';
import { Card } from '../../components/ui/Card.jsx';
import { Button, SelectInput } from '../../components/ui/Form.jsx';
import { EmptyState, ErrorState, LoadingState } from '../../components/ui/States.jsx';
import { RUN_STATUS, TYPE_SHORT, runSummary } from '../../erp/erpMeta.js';
import { useApi } from '../../hooks/useApi.js';
import { formatDateTime } from '../../utils/format.js';

/** ERP SYNC HISTORY — /erp/history: every synchronisation with per-type counts and errors. */
function RunRow({ r }) {
  const [open, setOpen] = useState(false);
  return (
    <li className="py-2.5">
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} className="flex w-full flex-wrap items-center gap-x-3 gap-y-1 text-left text-sm">
        <RunStatusBadge status={r.status} />
        <span className="font-medium text-slate-800">{r.connection?.name || 'Deleted connection'}</span>
        {r.mode === 'mock' && <MockTag />}
        <span className="text-xs text-slate-500">
          {formatDateTime(r.startedAt)} · {r.trigger}
          {r.attempt > 1 ? ` (attempt ${r.attempt})` : ''}
          {r.triggeredBy?.name ? ` by ${r.triggeredBy.name}` : ''}
          {r.durationMs != null ? ` · ${(r.durationMs / 1000).toFixed(1)} s` : ''}
        </span>
        <span className="text-xs text-slate-600 sm:ml-auto">{runSummary(r)}</span>
        <ChevronDown className={`h-4 w-4 text-slate-400 transition ${open ? 'rotate-180' : ''}`} aria-hidden />
      </button>
      {open && (
        <div className="mt-2 space-y-2 rounded-lg bg-slate-50 p-3 text-xs">
          {r.message && <p className={r.status === 'success' ? 'text-slate-600' : 'text-red-700'}>{r.message}</p>}
          {r.perType?.length > 0 && (
            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <thead className="text-slate-500">
                  <tr>{['Data', 'Fetched', 'New', 'Updated', 'Unchanged', 'Invalid', 'Duplicates', 'Result'].map((h) => <th key={h} className="py-1 pr-3 font-medium">{h}</th>)}</tr>
                </thead>
                <tbody>
                  {r.perType.map((p) => (
                    <tr key={p.type} className="border-t border-slate-200">
                      <td className="py-1 pr-3 font-medium">{TYPE_SHORT[p.type] || p.type}</td>
                      <td className="py-1 pr-3">{p.fetched}</td>
                      <td className="py-1 pr-3">{p.created}</td>
                      <td className="py-1 pr-3">{p.updated}</td>
                      <td className="py-1 pr-3">{p.unchanged}</td>
                      <td className="py-1 pr-3">{p.invalid}</td>
                      <td className="py-1 pr-3">{p.duplicates}</td>
                      <td className={`py-1 pr-3 ${p.ok ? 'text-emerald-700' : 'text-red-700'}`}>{p.ok ? 'OK' : p.error}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {r.failures?.length > 0 && (
            <ul className="space-y-0.5 text-red-700">{r.failures.map((f, i) => <li key={`${f.code}${i}`}><code>{f.code}</code> {f.type ? `(${f.type}) ` : ''}{f.message}</li>)}</ul>
          )}
        </div>
      )}
    </li>
  );
}

export default function ErpSyncHistoryPage() {
  const [params, setParams] = useSearchParams();
  const page = Number(params.get('page') || 1);
  const connection = params.get('connection') || '';
  const status = params.get('status') || '';
  const connections = useApi((opts) => erpApi.connections(opts), []);
  const list = useApi((opts) => erpApi.history({ page, limit: 20, ...(connection ? { connection } : {}), ...(status ? { status } : {}) }, opts), [page, connection, status]);
  const setParam = (k, v) => {
    const next = new URLSearchParams(params);
    if (v) next.set(k, v);
    else next.delete(k);
    if (k !== 'page') next.delete('page');
    setParams(next);
  };

  return (
    <div className="space-y-4 pb-20 md:pb-0">
      <Link to="/erp" className="inline-flex items-center gap-1 text-sm font-medium text-navy-700 hover:underline"><ArrowLeft className="h-4 w-4" aria-hidden /> ERP integration</Link>
      <h1 className="flex items-center gap-2 text-xl font-bold text-slate-900 sm:text-2xl"><History className="h-6 w-6 text-navy-700" aria-hidden /> Synchronisation history</h1>
      <Card>
        <div className="grid gap-2 sm:grid-cols-2">
          <label className="sr-only" htmlFor="h-conn">Connection</label>
          <SelectInput id="h-conn" value={connection} onChange={(e) => setParam('connection', e.target.value)}>
            <option value="">All connections</option>
            {(connections.data || []).map((c) => <option key={c._id} value={c._id}>{c.name}{c.mode === 'mock' ? ' (MOCK)' : ''}</option>)}
          </SelectInput>
          <label className="sr-only" htmlFor="h-status">Result</label>
          <SelectInput id="h-status" value={status} onChange={(e) => setParam('status', e.target.value)}>
            <option value="">All results</option>
            {Object.entries(RUN_STATUS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
          </SelectInput>
        </div>
      </Card>
      {list.loading && <LoadingState label="Loading history…" />}
      {list.error && <ErrorState error={list.error} onRetry={list.reload} />}
      {list.data && list.data.length === 0 && <EmptyState title="No synchronisations" description="Run a sync from the ERP dashboard." />}
      {list.data && list.data.length > 0 && (
        <Card>
          <ul className="divide-y divide-slate-100">{list.data.map((r) => <RunRow key={r._id} r={r} />)}</ul>
          {list.meta && list.meta.totalPages > 1 && (
            <nav className="mt-3 flex items-center justify-center gap-3 text-sm" aria-label="Pagination">
              <Button variant="secondary" disabled={page <= 1} onClick={() => setParam('page', String(page - 1))}>Previous</Button>
              <span className="text-slate-500">Page {list.meta.page} of {list.meta.totalPages}</span>
              <Button variant="secondary" disabled={page >= list.meta.totalPages} onClick={() => setParam('page', String(page + 1))}>Next</Button>
            </nav>
          )}
        </Card>
      )}
    </div>
  );
}
