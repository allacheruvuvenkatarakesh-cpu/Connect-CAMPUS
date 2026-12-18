import { ArrowLeft, History, Lock, Search } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { approvalsApi } from '../../api/endpoints.js';
import { roleLabel } from '../../auth/permissions.js';
import { AnnouncementStatusBadge } from '../../components/announcements/AnnouncementBadges.jsx';
import { Button, SelectInput, TextInput } from '../../components/ui/Form.jsx';
import { EmptyState, ErrorState, LoadingState } from '../../components/ui/States.jsx';
import { useApi } from '../../hooks/useApi.js';
import { useLiveEvent } from '../../realtime/RealtimeContext.js';
import { APPROVAL_ACTIONS, approvalActionMeta } from '../../utils/announcementMeta.js';
import { formatCollege } from '../../utils/datetime.js';

/** Read-only, append-only record of every submission and decision. */
export default function ApprovalHistoryPage() {
  const [params, setParams] = useSearchParams();
  const page = Number(params.get('page')) || 1;
  const action = params.get('action') || '';
  const mine = params.get('mine') === 'true';
  const from = params.get('from') || '';
  const to = params.get('to') || '';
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
      approvalsApi.history(
        {
          page,
          limit: 20,
          action: action || undefined,
          mine: mine ? 'true' : undefined,
          search: params.get('search') || undefined,
          from: from || undefined,
          to: to || undefined,
        },
        opts,
      ),
    [params.toString()],
  );
  useLiveEvent(['announcement:submitted', 'announcement:approved', 'announcement:rejected'], () => page === 1 && list.reload());

  return (
    <div className="space-y-4">
      <Link to="/approvals" className="inline-flex items-center gap-1 text-sm font-medium text-navy-700 hover:underline">
        <ArrowLeft className="h-4 w-4" aria-hidden /> Approvals dashboard
      </Link>
      <div>
        <h1 className="text-xl font-bold text-slate-900 sm:text-2xl">Approval history</h1>
        <p className="flex items-center gap-1 text-sm text-slate-500">
          <Lock className="h-3.5 w-3.5" aria-hidden /> Permanent record. Entries cannot be edited or deleted.
        </p>
      </div>

      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-[1fr_auto_auto_auto]">
        <label className="relative">
          <span className="sr-only">Search by title</span>
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden />
          <TextInput type="search" placeholder="Search announcement title" value={search} onChange={(e) => setSearch(e.target.value)} className="pl-9" />
        </label>
        <SelectInput aria-label="Action" value={action} onChange={(e) => setParam('action', e.target.value)}>
          <option value="">All actions</option>
          {APPROVAL_ACTIONS.map((a) => (
            <option key={a.value} value={a.value}>{a.label}</option>
          ))}
        </SelectInput>
        <TextInput type="date" aria-label="From date" value={from} max={to || undefined} onChange={(e) => setParam('from', e.target.value)} />
        <TextInput type="date" aria-label="To date" value={to} min={from || undefined} onChange={(e) => setParam('to', e.target.value)} />
      </div>
      <label className="inline-flex items-center gap-2 text-sm text-slate-700">
        <input type="checkbox" className="h-4 w-4 rounded border-slate-300" checked={mine} onChange={(e) => setParam('mine', e.target.checked ? 'true' : '')} />
        Only my actions
      </label>

      {list.loading && <LoadingState label="Loading history…" />}
      {list.error && <ErrorState error={list.error} onRetry={list.reload} />}
      {list.data?.length === 0 && <EmptyState icon={History} title="No matching entries" />}

      {list.data?.length > 0 && (
        <>
          {/* Table on desktop */}
          <div className="hidden overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-slate-200/70 md:block">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-4 py-3">When</th>
                  <th className="px-4 py-3">Announcement</th>
                  <th className="px-4 py-3">Action</th>
                  <th className="px-4 py-3">Submitted by</th>
                  <th className="px-4 py-3">Reviewed by</th>
                  <th className="px-4 py-3">Status change</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {list.data.map((e) => {
                  const m = approvalActionMeta(e.action);
                  return (
                    <tr key={e._id} className="align-top">
                      <td className="whitespace-nowrap px-4 py-3 text-slate-500">{formatCollege(e.at)}</td>
                      <td className="max-w-xs px-4 py-3">
                        <Link to={`/announcements/${e.announcementId}`} className="font-medium text-navy-700 hover:underline">{e.announcementTitle}</Link>
                        {e.reason && <p className="text-xs text-red-700">Reason: {e.reason}</p>}
                        {e.comment && <p className="text-xs text-slate-500">Comment: {e.comment}</p>}
                      </td>
                      <td className="px-4 py-3"><span className={`rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${m.cls}`}>{m.label}</span></td>
                      <td className="px-4 py-3 text-slate-700">{e.submittedBy?.name || '—'}</td>
                      <td className="px-4 py-3 text-slate-700">
                        {e.reviewedBy?.name}
                        <span className="block text-xs text-slate-400">{roleLabel(e.reviewedBy?.role)}</span>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-xs text-slate-600">
                        {e.fromStatus} → {e.toStatus}
                        {e.currentStatus && <span className="mt-1 block"><AnnouncementStatusBadge status={e.currentStatus} /></span>}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Cards on phones */}
          <ul className="space-y-2 md:hidden">
            {list.data.map((e) => {
              const m = approvalActionMeta(e.action);
              return (
                <li key={e._id} className="rounded-2xl bg-white p-4 text-sm shadow-sm ring-1 ring-slate-200/70">
                  <div className="flex items-center justify-between gap-2">
                    <span className={`rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${m.cls}`}>{m.label}</span>
                    <span className="text-xs text-slate-400">{formatCollege(e.at)}</span>
                  </div>
                  <Link to={`/announcements/${e.announcementId}`} className="mt-1.5 block font-medium text-navy-700">{e.announcementTitle}</Link>
                  <p className="text-xs text-slate-500">
                    By {e.submittedBy?.name || '—'} · reviewed by {e.reviewedBy?.name} · {e.fromStatus} → {e.toStatus}
                  </p>
                  {e.reason && <p className="mt-1 text-xs text-red-700">Reason: {e.reason}</p>}
                </li>
              );
            })}
          </ul>
        </>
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
