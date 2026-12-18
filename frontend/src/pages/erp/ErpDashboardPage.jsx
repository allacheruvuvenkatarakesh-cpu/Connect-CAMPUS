import { AlertTriangle, CheckCircle2, Clock, Database, FileText, History, Plug, Plus, RefreshCw, Settings2, Workflow, XCircle } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { erpApi } from '../../api/endpoints.js';
import { PERM } from '../../auth/permissions.js';
import { useAuth } from '../../auth/useAuth.js';
import { ConnectionStateBadge, MockBanner, MockTag, RunStatusBadge } from '../../components/erp/ErpBits.jsx';
import { Card, StatCard } from '../../components/ui/Card.jsx';
import { Button } from '../../components/ui/Form.jsx';
import { EmptyState, ErrorState, LoadingState } from '../../components/ui/States.jsx';
import { useToast } from '../../components/ui/ToastContext.js';
import { useApi } from '../../hooks/useApi.js';
import { TYPE_SHORT, runSummary } from '../../erp/erpMeta.js';
import { formatDateTime, timeAgo } from '../../utils/format.js';

/**
 * ERP INTEGRATION DASHBOARD — /erp
 * Connection status (MOCK vs verified live), last sync, imported totals, sync success/failure
 * counts, ERP drafts waiting for people, and recent sync logs. Sync and test buttons for admins.
 */
function ConnectionCard({ c, canManage, onChanged }) {
  const toast = useToast();
  const [busy, setBusy] = useState('');
  const [result, setResult] = useState(null);

  const test = async () => {
    setBusy('test');
    setResult(null);
    try {
      const { data } = await erpApi.test({ connectionId: c._id });
      setResult({ ok: data.ok, text: data.message });
      onChanged();
    } catch (err) {
      setResult({ ok: false, text: err.message });
    } finally {
      setBusy('');
    }
  };
  const sync = async () => {
    setBusy('sync');
    setResult(null);
    try {
      const { data } = await erpApi.sync(c._id);
      setResult({ ok: data.status !== 'failed', text: `${data.status === 'partial' ? 'Partly synchronised' : 'Synchronised'}: ${runSummary(data)}` });
      toast.success(`ERP sync ${data.status}`);
    } catch (err) {
      const run = err.details?.run;
      setResult({ ok: false, text: run ? `${err.message} (${runSummary(run)})` : err.message });
    } finally {
      setBusy('');
      onChanged();
    }
  };

  return (
    <li className="rounded-xl p-4 ring-1 ring-slate-200">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="flex flex-wrap items-center gap-2 font-semibold text-slate-900">
            {c.name} {c.mode === 'mock' && <MockTag />}
          </p>
          <p className="mt-0.5 truncate text-xs text-slate-500">{c.mode === 'mock' ? 'Built-in sample data (no network)' : c.baseUrl}{c.vendor ? ` · ${c.vendor}` : ''}</p>
        </div>
        <ConnectionStateBadge state={c.state} />
      </div>
      <dl className="mt-3 grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
        <div><dt className="text-slate-400">Last sync</dt><dd className="font-medium text-slate-700">{c.lastSyncAt ? timeAgo(c.lastSyncAt) : 'Never'}</dd></div>
        <div><dt className="text-slate-400">Result</dt><dd>{c.lastSyncStatus ? <RunStatusBadge status={c.lastSyncStatus} /> : '—'}</dd></div>
        <div><dt className="text-slate-400">Schedule</dt><dd className="font-medium text-slate-700">{c.syncIntervalMinutes ? `Every ${c.syncIntervalMinutes >= 60 ? `${c.syncIntervalMinutes / 60} h` : `${c.syncIntervalMinutes} min`}` : 'Manual'}</dd></div>
        <div><dt className="text-slate-400">Data</dt><dd className="font-medium text-slate-700">{c.endpoints.filter((e) => e.enabled).map((e) => TYPE_SHORT[e.type]).join(', ') || 'None'}</dd></div>
      </dl>
      {c.lastTest?.at && (
        <p className={`mt-2 flex items-start gap-1.5 text-xs ${c.lastTest.ok ? 'text-emerald-700' : 'text-red-700'}`}>
          {c.lastTest.ok ? <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden /> : <XCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />}
          Last test {timeAgo(c.lastTest.at)}: {c.lastTest.message}
        </p>
      )}
      {c.mode === 'rest' && !c.auth.credentialAvailable && (
        <p className="mt-2 flex items-start gap-1.5 text-xs text-amber-800"><AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden /> The credential is not available on the server{c.auth.credentialEnv ? ` (${c.auth.credentialEnv} is not set)` : ''}.</p>
      )}
      {result && (
        <p className={`mt-2 rounded-lg px-3 py-2 text-xs ${result.ok ? 'bg-emerald-50 text-emerald-800' : 'bg-red-50 text-red-800'}`} role={result.ok ? 'status' : 'alert'}>
          {result.text}
        </p>
      )}
      {canManage && (
        <div className="mt-3 flex flex-wrap gap-2">
          <Button type="button" className="!px-3 !py-1.5 text-xs" loading={busy === 'sync'} disabled={Boolean(busy) || !c.isActive || c.syncing} onClick={sync}>
            <RefreshCw className="h-3.5 w-3.5" aria-hidden /> {c.syncing ? 'Syncing…' : 'Sync now'}
          </Button>
          <Button type="button" variant="secondary" className="!px-3 !py-1.5 text-xs" loading={busy === 'test'} disabled={Boolean(busy)} onClick={test}>
            <Plug className="h-3.5 w-3.5" aria-hidden /> Test connection
          </Button>
          <Link to={`/erp/connections/${c._id}/edit`} className="inline-flex items-center gap-1.5 rounded-lg bg-white px-3 py-1.5 text-xs font-medium text-slate-700 ring-1 ring-slate-200 hover:bg-slate-50">
            <Settings2 className="h-3.5 w-3.5" aria-hidden /> Settings
          </Link>
        </div>
      )}
    </li>
  );
}

export default function ErpDashboardPage() {
  const { can } = useAuth();
  const canManage = can(PERM.ERP_MANAGE);
  const { data, error, loading, reload } = useApi((opts) => erpApi.dashboard(opts), [], { pollMs: 30000 });
  const t = data?.totals;

  return (
    <div className="space-y-4 pb-20 md:pb-0">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-xl font-bold text-slate-900 sm:text-2xl"><Workflow className="h-6 w-6 text-navy-700" aria-hidden />ERP integration</h1>
          <p className="text-sm text-slate-500">Imports academic data from the college ERP. It only creates drafts — people review, submit and approve them.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link to="/erp/records" className="inline-flex items-center gap-1.5 rounded-lg bg-white px-3 py-2.5 text-sm font-medium text-slate-700 ring-1 ring-slate-200 hover:bg-slate-50"><Database className="h-4 w-4" aria-hidden /> Imported records</Link>
          <Link to="/erp/history" className="inline-flex items-center gap-1.5 rounded-lg bg-white px-3 py-2.5 text-sm font-medium text-slate-700 ring-1 ring-slate-200 hover:bg-slate-50"><History className="h-4 w-4" aria-hidden /> Sync history</Link>
          {canManage && (
            <Link to="/erp/connections/new" className="inline-flex items-center gap-1.5 rounded-lg bg-navy-900 px-3 py-2.5 text-sm font-semibold text-white hover:bg-navy-800"><Plus className="h-4 w-4" aria-hidden /> Add connection</Link>
          )}
        </div>
      </div>

      {loading && <LoadingState label="Loading ERP status…" />}
      {error && <ErrorState error={error} onRetry={reload} />}
      {data && (
        <>
          {data.connections.length > 0 && data.connections.every((c) => c.mode === 'mock') && (
            <MockBanner>Only MOCK connections are configured: everything shown is sample data, not information from your college ERP. Add a REST connection with your ERP's documented API to import real data.</MockBanner>
          )}
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <StatCard label="Imported records" value={t.importedRecords} icon={Database} hint={t.invalidRecords ? `${t.invalidRecords} invalid` : 'all valid'} tone={t.invalidRecords ? 'amber' : 'navy'} />
            <StatCard label="Last sync" value={t.lastSyncAt ? timeAgo(t.lastSyncAt) : 'Never'} icon={Clock} hint={t.lastSyncAt ? formatDateTime(t.lastSyncAt) : undefined} tone="slate" />
            <StatCard label="Successful syncs" value={t.successfulSyncs} icon={CheckCircle2} tone="green" hint={t.partialSyncs ? `+ ${t.partialSyncs} partial` : undefined} />
            <StatCard label="Failed syncs" value={t.failedSyncs} icon={XCircle} tone={t.failedSyncs ? 'red' : 'slate'} />
          </div>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Link to="/announcements?status=draft" className="block"><StatCard label="ERP drafts to review" value={t.pendingDrafts} icon={FileText} tone={t.pendingDrafts ? 'amber' : 'slate'} hint="Not yet submitted" /></Link>
            <StatCard label="Awaiting approval" value={t.awaitingApproval} icon={Clock} tone="navy" hint="Submitted to the Principal" />
            <Link to="/erp/records?changed=true" className="block"><StatCard label="Changed after drafting" value={t.changedSinceDraft} icon={AlertTriangle} tone={t.changedSinceDraft ? 'amber' : 'slate'} hint="ERP data changed" /></Link>
            <StatCard label="Connections" value={data.connections.length} icon={Plug} tone="slate" hint={`${data.connections.filter((c) => c.verifiedLive).length} verified live`} />
          </div>

          <div className="grid gap-4 lg:grid-cols-5">
            <Card title="Connections" className="lg:col-span-3">
              {data.connections.length === 0 ? (
                <EmptyState title="No ERP connection yet" description={canManage ? 'Start with a MOCK connection to try the workflow, or connect your ERP over REST.' : 'An administrator has not configured an ERP connection.'}>
                  {canManage && <Link to="/erp/connections/new" className="mt-3 inline-block text-sm font-medium text-navy-700 hover:underline">Add a connection</Link>}
                </EmptyState>
              ) : (
                <ul className="space-y-3">{data.connections.map((c) => <ConnectionCard key={c._id} c={c} canManage={canManage} onChanged={reload} />)}</ul>
              )}
            </Card>

            <div className="space-y-4 lg:col-span-2">
              <Card title="Imported by type">
                <ul className="grid grid-cols-2 gap-2 text-sm">
                  {Object.entries(t.byType).map(([type, n]) => (
                    <li key={type}>
                      <Link to={`/erp/records?type=${type}`} className="flex items-center justify-between rounded-lg px-3 py-2 ring-1 ring-slate-200 hover:bg-slate-50">
                        <span className="text-slate-600">{TYPE_SHORT[type]}</span>
                        <span className="font-semibold text-slate-900">{n}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </Card>
              <Card title="Server settings">
                <ul className="space-y-1.5 text-xs text-slate-600">
                  <li>Encrypted secret storage: <strong className={data.environment.encryptionAvailable ? 'text-emerald-700' : 'text-amber-700'}>{data.environment.encryptionAvailable ? 'available' : 'off (set ERP_ENCRYPTION_KEY)'}</strong></li>
                  <li>Credential variables on the server: {data.environment.credentialEnvs.length ? data.environment.credentialEnvs.join(', ') : 'none'}</li>
                  <li>Scheduled sync: {data.environment.scheduledSyncEnabled ? `on (minimum every ${data.environment.minSyncIntervalMinutes} min)` : 'off'}</li>
                </ul>
              </Card>
            </div>
          </div>

          <Card title="Recent synchronisation logs" action={<Link to="/erp/history" className="text-xs font-medium text-navy-700 hover:underline">All history</Link>}>
            {data.recentRuns.length === 0 ? (
              <p className="text-sm text-slate-500">No synchronisation has run yet.</p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {data.recentRuns.map((r) => (
                  <li key={r._id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2.5 text-sm">
                    <RunStatusBadge status={r.status} />
                    <span className="font-medium text-slate-800">{r.connection?.name || 'Deleted connection'}</span>
                    {r.mode === 'mock' && <MockTag />}
                    <span className="text-xs text-slate-500">{r.trigger}{r.triggeredBy?.name ? ` by ${r.triggeredBy.name}` : r.trigger !== 'manual' ? ' (scheduler)' : ''} · {timeAgo(r.startedAt)}</span>
                    <span className="w-full text-xs text-slate-600 sm:ml-auto sm:w-auto">{runSummary(r)}</span>
                    {r.message && r.status !== 'success' && <span className="w-full text-xs text-red-700">{r.message}</span>}
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </>
      )}
    </div>
  );
}
