import { AlertTriangle, ArrowLeft, ChevronRight, Database, Search } from 'lucide-react';
import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { erpApi } from '../../api/endpoints.js';
import { AnnouncementStatusBadge } from '../../components/announcements/AnnouncementBadges.jsx';
import { MockTag, RecordStatusBadge } from '../../components/erp/ErpBits.jsx';
import { Card } from '../../components/ui/Card.jsx';
import { Button, SelectInput, TextInput } from '../../components/ui/Form.jsx';
import { EmptyState, ErrorState, LoadingState } from '../../components/ui/States.jsx';
import { ERP_TYPES, RECORD_STATUS, TYPE_SHORT, recordTitle } from '../../erp/erpMeta.js';
import { useApi } from '../../hooks/useApi.js';
import { timeAgo } from '../../utils/format.js';

/**
 * IMPORTED ERP RECORDS — /erp/records
 * Everything the ERP sent, after validation: filter by connection, type and status. Invalid
 * records show why; records with drafts show the announcement's approval status.
 */
export default function ErpRecordsPage() {
  const [params, setParams] = useSearchParams();
  const page = Number(params.get('page') || 1);
  const filters = {
    connection: params.get('connection') || '',
    type: params.get('type') || '',
    status: params.get('status') || '',
    q: params.get('q') || '',
    changed: params.get('changed') === 'true' ? 'true' : '',
  };
  const [q, setQ] = useState(filters.q);
  const connections = useApi((opts) => erpApi.connections(opts), []);
  const list = useApi(
    (opts) => erpApi.records(Object.fromEntries(Object.entries({ ...filters, page, limit: 25 }).filter(([, v]) => v !== '' && v !== undefined)), opts),
    [params.toString()],
  );

  const setParam = (key, value) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    if (key !== 'page') next.delete('page');
    setParams(next);
  };

  return (
    <div className="space-y-4 pb-20 md:pb-0">
      <Link to="/erp" className="inline-flex items-center gap-1 text-sm font-medium text-navy-700 hover:underline"><ArrowLeft className="h-4 w-4" aria-hidden /> ERP integration</Link>
      <div>
        <h1 className="flex items-center gap-2 text-xl font-bold text-slate-900 sm:text-2xl"><Database className="h-6 w-6 text-navy-700" aria-hidden /> Imported records</h1>
        <p className="text-sm text-slate-500">Validated data from the ERP. Open a record to preview its announcement draft.</p>
      </div>

      <Card>
        <form
          className="grid gap-2 sm:grid-cols-2 lg:grid-cols-5"
          onSubmit={(e) => {
            e.preventDefault();
            setParam('q', q.trim());
          }}
        >
          <label className="sr-only" htmlFor="rec-conn">Connection</label>
          <SelectInput id="rec-conn" value={filters.connection} onChange={(e) => setParam('connection', e.target.value)}>
            <option value="">All connections</option>
            {(connections.data || []).map((c) => <option key={c._id} value={c._id}>{c.name}{c.mode === 'mock' ? ' (MOCK)' : ''}</option>)}
          </SelectInput>
          <label className="sr-only" htmlFor="rec-type">Type</label>
          <SelectInput id="rec-type" value={filters.type} onChange={(e) => setParam('type', e.target.value)}>
            <option value="">All types</option>
            {ERP_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
          </SelectInput>
          <label className="sr-only" htmlFor="rec-status">Status</label>
          <SelectInput id="rec-status" value={filters.status} onChange={(e) => setParam('status', e.target.value)}>
            <option value="">All statuses</option>
            {Object.entries(RECORD_STATUS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
          </SelectInput>
          <div className="relative">
            <label className="sr-only" htmlFor="rec-q">Search</label>
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden />
            <TextInput id="rec-q" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search id, title, company…" className="!pl-9" />
          </div>
          <label className="flex items-center gap-2 text-sm text-slate-700">
            <input type="checkbox" checked={filters.changed === 'true'} onChange={(e) => setParam('changed', e.target.checked ? 'true' : '')} className="rounded border-slate-300" />
            Changed after drafting
          </label>
        </form>
      </Card>

      {list.loading && <LoadingState label="Loading records…" />}
      {list.error && <ErrorState error={list.error} onRetry={list.reload} />}
      {list.data && list.data.length === 0 && <EmptyState title="No records" description="Nothing matches these filters yet. Run a synchronisation from the ERP dashboard." />}
      {list.data && list.data.length > 0 && (
        <Card>
          <p className="mb-2 text-xs text-slate-500">{list.meta?.total} record{list.meta?.total === 1 ? '' : 's'}</p>
          {/* Table on wide screens, cards on phones */}
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full text-left text-sm">
              <thead className="text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="py-2 pr-3 font-medium">Record</th>
                  <th className="py-2 pr-3 font-medium">Type</th>
                  <th className="py-2 pr-3 font-medium">Status</th>
                  <th className="py-2 pr-3 font-medium">Announcement</th>
                  <th className="py-2 pr-3 font-medium">Last seen</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {list.data.map((r) => (
                  <tr key={r._id} className="hover:bg-slate-50">
                    <td className="py-2.5 pr-3">
                      <Link to={`/erp/records/${r._id}`} className="font-medium text-slate-900 hover:underline">{recordTitle(r)}</Link>
                      <span className="block text-xs text-slate-500">{r.externalId} · v{r.version} · {r.connection?.name} {r.connection?.mode === 'mock' && <MockTag className="ml-1" />}</span>
                    </td>
                    <td className="py-2.5 pr-3 text-slate-600">{TYPE_SHORT[r.type]}</td>
                    <td className="py-2.5 pr-3">
                      <RecordStatusBadge status={r.status} ignored={r.ignored} />
                      {r.status === 'invalid' && <span className="mt-1 block max-w-xs truncate text-xs text-red-700">{r.validationErrors.map((e) => `${e.field} ${e.message}`).join('; ')}</span>}
                    </td>
                    <td className="py-2.5 pr-3">
                      {r.announcement?.status ? <AnnouncementStatusBadge status={r.announcement.status} /> : <span className="text-xs text-slate-400">—</span>}
                      {r.changedSinceDraft && <span className="mt-1 flex items-center gap-1 text-xs text-amber-700"><AlertTriangle className="h-3 w-3" aria-hidden /> ERP changed</span>}
                    </td>
                    <td className="py-2.5 pr-3 text-xs text-slate-500">{timeAgo(r.lastSeenAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <ul className="space-y-2 md:hidden">
            {list.data.map((r) => (
              <li key={r._id}>
                <Link to={`/erp/records/${r._id}`} className="flex items-center gap-3 rounded-xl px-3 py-2.5 ring-1 ring-slate-200">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold text-slate-900">{recordTitle(r)}</span>
                    <span className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                      {TYPE_SHORT[r.type]} · <RecordStatusBadge status={r.status} ignored={r.ignored} />
                      {r.announcement?.status && <AnnouncementStatusBadge status={r.announcement.status} />}
                      {r.connection?.mode === 'mock' && <MockTag />}
                    </span>
                  </span>
                  <ChevronRight className="h-4 w-4 shrink-0 text-slate-300" aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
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
