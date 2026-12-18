import { Activity, AlertTriangle, CheckCircle2, Clock, Cpu, FlaskConical, Plug, RefreshCw, RotateCcw, Send, Server, Settings2, XCircle } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { announcementsApi, gatewaysApi, ledApi } from '../../api/endpoints.js';
import { PERM } from '../../auth/permissions.js';
import { useAuth } from '../../auth/useAuth.js';
import LedPreview from '../../components/announcements/LedPreview.jsx';
import { Card, StatCard } from '../../components/ui/Card.jsx';
import { Button, Notice, SelectInput } from '../../components/ui/Form.jsx';
import { EmptyState, ErrorState, LoadingState } from '../../components/ui/States.jsx';
import { useToast } from '../../components/ui/ToastContext.js';
import { useApi } from '../../hooks/useApi.js';
import { JOB_STATE, READINESS, jobBadge, lastCommunication, newRequestId } from '../../led/ledMeta.js';
import { formatDateTime, timeAgo } from '../../utils/format.js';

/**
 * LED OPERATIONS — /led   (LED Operator, Super Admin; Principal read-only)
 * Screens and their controller information, gateway connection status, connection tests,
 * message preview and sending, pending jobs, delivery history, failed jobs with retry.
 * Simulated and real hardware results are always shown differently.
 */
const pill = 'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset';

function JobBadge({ job }) {
  const m = JOB_STATE[job.state] || JOB_STATE.unknown;
  return (
    <span className={`${pill} ${m.cls}`}>
      {job.isSimulated && <FlaskConical className="h-3 w-3" aria-hidden />}
      {jobBadge(job)}
    </span>
  );
}

function SimTag({ simulated }) {
  return simulated ? (
    <span className={`${pill} bg-violet-50 text-violet-700 ring-violet-200`}>
      <FlaskConical className="h-3 w-3" aria-hidden /> SIMULATED
    </span>
  ) : (
    <span className={`${pill} bg-emerald-50 text-emerald-700 ring-emerald-200`}>
      <Cpu className="h-3 w-3" aria-hidden /> Real adapter
    </span>
  );
}

function GatewayCard({ g, canTest, canManageGateways, onChanged }) {
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);
  const simulatedOnly = g.isSimulated || g.agent?.simulatedOnly || !g.agent;
  const test = async () => {
    setBusy(true);
    setResult(null);
    try {
      const { data } = await gatewaysApi.test(g._id);
      setResult(data);
      onChanged();
    } catch (e) {
      setResult({ ok: false, detail: e.message });
    } finally {
      setBusy(false);
    }
  };
  const last = lastCommunication(g);
  return (
    <li className="rounded-xl p-4 ring-1 ring-slate-200">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="flex flex-wrap items-center gap-2 font-semibold text-slate-900">
            <Server className="h-4 w-4 text-slate-500" aria-hidden /> {g.name} <SimTag simulated={simulatedOnly} />
          </p>
          <p className="mt-0.5 text-xs text-slate-500">{g.isSimulated ? 'Built-in browser simulator' : `${g.location || 'Location not set'} · agent ${g.agent?.agentVersion || '—'}`}</p>
        </div>
        <span className={`${pill} ${g.connected ? 'bg-emerald-50 text-emerald-700 ring-emerald-200' : 'bg-red-50 text-red-700 ring-red-200'}`}>
          <span className={`h-1.5 w-1.5 rounded-full ${g.connected ? 'bg-emerald-500' : 'bg-red-500'}`} aria-hidden />
          {g.connected ? 'Connected' : g.isActive ? 'Offline' : 'Disabled'}
        </span>
      </div>
      <dl className="mt-3 grid grid-cols-2 gap-2 text-xs">
        <div><dt className="text-slate-400">Last communication</dt><dd className="font-medium text-slate-700">{g.isSimulated ? 'In-process (always on)' : last ? timeAgo(last) : 'Never'}</dd></div>
        <div><dt className="text-slate-400">Adapters</dt><dd className="font-medium text-slate-700">{g.isSimulated ? 'Browser simulator' : g.agent?.adapters?.map((a) => a.id).join(', ') || '—'}</dd></div>
        <div><dt className="text-slate-400">Queue / unsent reports</dt><dd className="font-medium text-slate-700">{g.agent ? `${g.agent.queueDepth} / ${g.agent.outboxDepth}` : '—'}</dd></div>
        <div><dt className="text-slate-400">Last test</dt><dd className={`font-medium ${g.lastTest?.ok ? 'text-emerald-700' : g.lastTest ? 'text-red-700' : 'text-slate-700'}`}>{g.lastTest ? `${g.lastTest.ok ? 'OK' : g.lastTest.code} · ${timeAgo(g.lastTest.at)}` : 'Never'}</dd></div>
      </dl>
      {g.agent?.lastError && <p className="mt-2 text-xs text-red-700">Agent reports: {g.agent.lastError}</p>}
      {result && (
        <div className={`mt-2 rounded-lg px-3 py-2 text-xs ${result.ok ? 'bg-emerald-50 text-emerald-800' : 'bg-red-50 text-red-800'}`} role={result.ok ? 'status' : 'alert'}>
          <p className="font-medium">{result.ok ? 'Gateway answered' : 'Test failed'}{result.latencyMs != null ? ` in ${result.latencyMs} ms` : ''}: {result.detail}</p>
          {result.screens?.length > 0 && (
            <ul className="mt-1 space-y-0.5">
              {result.screens.map((x) => (
                <li key={x.screenId}>
                  Screen …{x.screenId.slice(-6)}: {x.reachable === true ? 'reachable' : x.reachable === false ? 'NOT reachable' : 'unknown'}{x.simulated ? ' (simulated)' : ''} — {x.detail}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
      <div className="mt-3 flex flex-wrap gap-2">
        {canTest && (
          <Button type="button" variant="secondary" className="!px-3 !py-1.5 text-xs" loading={busy} onClick={test} disabled={!g.isActive}>
            <Plug className="h-3.5 w-3.5" aria-hidden /> Test connection
          </Button>
        )}
        {canManageGateways && !g.isSimulated && (
          <Link to="/screens/monitoring" className="inline-flex items-center gap-1.5 rounded-lg bg-white px-3 py-1.5 text-xs font-medium text-slate-700 ring-1 ring-slate-200 hover:bg-slate-50">
            <Settings2 className="h-3.5 w-3.5" aria-hidden /> Keys &amp; settings
          </Link>
        )}
      </div>
    </li>
  );
}

function JobDetail({ id, canRetry, onChanged }) {
  const toast = useToast();
  const { data: job, error, loading, reload } = useApi((opts) => ledApi.job(id, opts), [id]);
  const [busy, setBusy] = useState(false);
  if (loading) return <LoadingState label="Loading job…" />;
  if (error) return <ErrorState error={error} onRetry={reload} />;
  const retry = async () => {
    setBusy(true);
    try {
      const { data } = await ledApi.retry(job._id);
      toast.success(`Retried: ${jobBadge(data)}`);
      onChanged(data._id);
    } catch (e) {
      toast.error(e.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="space-y-3 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        <JobBadge job={job} />
        <span className="font-semibold text-slate-900">{job.announcement?.title}</span>
        <span className="text-slate-500">→ {job.screen?.name}</span>
      </div>
      {job.isSimulated && <p className="rounded-lg bg-violet-50 px-3 py-2 text-xs text-violet-800">Simulated delivery: no physical LED board was addressed.</p>}
      {job.state === 'display_confirmed' && !job.isSimulated && <p className="rounded-lg bg-emerald-50 px-3 py-2 text-xs text-emerald-800">The controller confirmed the content is displayed.</p>}
      {job.errorCode && (
        <div className="rounded-lg bg-red-50 px-3 py-2 text-xs text-red-800">
          <p className="font-semibold">{job.errorCode}</p>
          <p>{job.errorMessage}</p>
        </div>
      )}
      <ol className="relative space-y-2 border-l border-slate-200 pl-4">
        {job.history.map((h, i) => (
          <li key={`${h.at}${i}`} className="text-xs">
            <span className="absolute -left-1.5 mt-1 h-3 w-3 rounded-full border-2 border-white bg-navy-600" aria-hidden />
            <span className="font-medium text-slate-800">{h.label}</span> <span className="text-slate-400">{formatDateTime(h.at)}</span>
            {h.detail && <p className="text-slate-600">{h.detail}</p>}
          </li>
        ))}
      </ol>
      <dl className="grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
        <div><dt className="text-slate-400">Gateway</dt><dd>{job.gateway?.name || '—'}</dd></div>
        <div><dt className="text-slate-400">Adapter</dt><dd>{job.adapter || '—'}</dd></div>
        <div><dt className="text-slate-400">Trigger</dt><dd>{job.trigger}</dd></div>
        <div><dt className="text-slate-400">Retries left</dt><dd>{job.retriesLeft}</dd></div>
      </dl>
      {job.attempts?.length > 1 && (
        <p className="text-xs text-slate-500">Earlier attempts for this screen: {job.attempts.slice(0, 6).map((a) => `${JOB_STATE[a.state]?.label || a.state}${a.isSimulated ? ' (sim)' : ''}`).join(' · ')}</p>
      )}
      {canRetry && ['failed', 'unknown'].includes(job.state) && (
        <Button type="button" onClick={retry} loading={busy} disabled={!job.retryable}>
          <RotateCcw className="h-4 w-4" aria-hidden /> {job.retryable ? 'Retry delivery' : 'Retry limit reached'}
        </Button>
      )}
    </div>
  );
}

const TABS = [
  { id: 'pending', label: 'Pending', params: { pending: 'true' } },
  { id: 'history', label: 'Delivery history', params: {} },
  { id: 'failed', label: 'Failed', params: { state: 'failed,unknown' } },
];

export default function LedOperationsPage() {
  const { can } = useAuth();
  const toast = useToast();
  const canPublish = can(PERM.ANN_PUBLISH);
  const canTest = can(PERM.HARDWARE_MANAGE) || can(PERM.SCREENS_MANAGE);
  const canHardware = can(PERM.HARDWARE_MANAGE);
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') || 'pending';
  const selectedJob = params.get('job');
  const summary = useApi((opts) => ledApi.summary(opts), [], { pollMs: 15000 });
  const jobs = useApi((opts) => ledApi.jobs({ ...TABS.find((t) => t.id === tab)?.params, limit: 20 }, opts), [tab], { pollMs: 10000 });
  const anns = useApi((opts) => (canPublish ? announcementsApi.list({ status: 'approved,scheduled,published', limit: 50, sort: 'newest' }, opts) : Promise.resolve({ data: [] })), [canPublish]);
  const [preview, setPreview] = useState({ announcementId: '', screenId: '' });
  const [sending, setSending] = useState(false);
  const [sendMsg, setSendMsg] = useState(null);

  const setParam = (k, v) => {
    const next = new URLSearchParams(params);
    if (v) next.set(k, v);
    else next.delete(k);
    setParams(next, { replace: true });
  };

  const s = summary.data;
  const ann = (anns.data || []).find((a) => a._id === preview.announcementId);
  const approvedScreens = useMemo(() => (ann?.targetScreens || []).map((t) => (typeof t === 'object' ? t : { _id: t })), [ann]);
  const screen = s?.screens.find((x) => x._id === preview.screenId);
  const previewItem = ann ? { title: ann.title, contentType: ann.contentType, content: ann.content, displaySettings: ann.displaySettings, media: ann.media } : null;

  const send = async () => {
    setSending(true);
    setSendMsg(null);
    try {
      const { data } = await ledApi.create(preview.announcementId, [preview.screenId], newRequestId());
      const j = data.jobs[0];
      setSendMsg({ ok: true, text: `Job created: ${j ? jobBadge(j) : 'queued'}${j?.isSimulated ? '. This is a simulated delivery.' : ''}` });
      toast.success('LED job created');
      jobs.reload();
      summary.reload();
      if (j) setParam('job', j._id);
    } catch (e) {
      setSendMsg({ ok: false, text: e.message });
    } finally {
      setSending(false);
    }
  };

  const real = s?.last24h?.real || {};
  const sim = s?.last24h?.simulated || {};

  return (
    <div className="space-y-4 pb-20 md:pb-0">
      <div>
        <h1 className="flex items-center gap-2 text-xl font-bold text-slate-900 sm:text-2xl"><Activity className="h-6 w-6 text-navy-700" aria-hidden /> LED operations</h1>
        <p className="text-sm text-slate-500">Approved announcements → gateway → controller. Every status shows what was actually confirmed, and simulated results are always marked.</p>
      </div>

      {summary.loading && <LoadingState label="Loading LED status…" />}
      {summary.error && <ErrorState error={summary.error} onRetry={summary.reload} />}
      {s && (
        <>
          {s.simulatorMode ? (
            <div role="status" className="flex items-start gap-3 rounded-xl bg-violet-50 px-4 py-3 text-sm text-violet-900 ring-1 ring-violet-200">
              <FlaskConical className="mt-0.5 h-5 w-5 shrink-0" aria-hidden />
              <div>
                <p className="font-semibold">Simulator mode — no physical LED board is connected</p>
                <p className="text-xs">Deliveries go to the browser simulator or a gateway's MOCK adapter. The college board's controller model and a documented interface are still needed (see each screen's hardware information).</p>
              </div>
            </div>
          ) : (
            <div role="status" className="flex items-start gap-3 rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-900 ring-1 ring-emerald-200">
              <Cpu className="mt-0.5 h-5 w-5 shrink-0" aria-hidden />
              <p>A gateway with a real controller adapter is connected. Results from it are real; simulated screens are still marked.</p>
            </div>
          )}

          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <StatCard label="Pending jobs" value={s.pendingJobs} icon={Clock} tone={s.pendingJobs ? 'amber' : 'slate'} hint="Queued, at gateway or accepted" />
            <StatCard label="Accepted (24 h)" value={(real.accepted_by_controller || 0) + (real.display_confirmed || 0)} icon={CheckCircle2} tone="green" hint={`Real hardware · ${sim.accepted_by_controller || 0} simulated`} />
            <StatCard label="Display confirmed (24 h)" value={real.display_confirmed || 0} icon={Cpu} tone="navy" hint="Real controller confirmations only" />
            <StatCard label="Failed / unknown (24 h)" value={(real.failed || 0) + (real.unknown || 0) + (sim.failed || 0) + (sim.unknown || 0)} icon={XCircle} tone={(real.failed || sim.failed) ? 'red' : 'slate'} hint={`${(sim.failed || 0) + (sim.unknown || 0)} simulated`} />
          </div>

          <div className="grid gap-4 lg:grid-cols-5">
            <Card title="Gateways" className="lg:col-span-2">
              {s.gateways.length === 0 ? (
                <p className="text-sm text-slate-500">No gateways registered.</p>
              ) : (
                <ul className="space-y-3">{s.gateways.map((g) => <GatewayCard key={g._id} g={g} canTest={canTest} canManageGateways={can(PERM.SCREENS_MANAGE)} onChanged={summary.reload} />)}</ul>
              )}
            </Card>

            <Card title="LED screens and controllers" className="lg:col-span-3">
              <ul className="divide-y divide-slate-100">
                {s.screens.map((x) => {
                  const r = READINESS[x.hardware.readiness] || READINESS.not_started;
                  const hwSim = x.integrationMode === 'simulated' || x.gateway?.isSimulated;
                  return (
                    <li key={x._id} className="flex flex-wrap items-center gap-x-3 gap-y-1.5 py-3">
                      <div className="min-w-0 flex-1">
                        <p className="flex flex-wrap items-center gap-2 text-sm font-semibold text-slate-900">
                          {x.name} <span className="text-xs font-normal text-slate-400">{x.code}</span>
                          {hwSim ? <span className={`${pill} bg-violet-50 text-violet-700 ring-violet-200`}>Browser simulator</span> : <span className={`${pill} bg-slate-50 text-slate-700 ring-slate-200`}>Hardware via {x.gateway?.name || 'no gateway'}</span>}
                          {x.isDemo && <span className={`${pill} bg-slate-100 text-slate-500 ring-slate-200`}>Demo</span>}
                        </p>
                        <p className="mt-0.5 text-xs text-slate-500">
                          Controller: {x.controller?.brand && x.controller.brand !== 'unknown' ? `${x.controller.brand} ${x.controller.model || ''}` : 'unknown'} · {x.dimensions?.widthPx}×{x.dimensions?.heightPx}px · last update {x.lastContentUpdateAt ? timeAgo(x.lastContentUpdateAt) : 'never'}
                        </p>
                      </div>
                      {!hwSim && <span className={`${pill} ${r.cls}`}>{r.label} · {x.hardware.knownCount}/{x.hardware.total}</span>}
                      <Link to={`/screens/${x._id}/hardware`} className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium text-navy-700 ring-1 ring-navy-200 hover:bg-navy-50">
                        <Cpu className="h-3.5 w-3.5" aria-hidden /> {canHardware ? 'Hardware discovery' : 'Hardware info'}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </Card>
          </div>

          {canPublish && (
            <Card title="Message preview and sending">
              <div className="grid gap-4 lg:grid-cols-2">
                <div className="space-y-3">
                  <label className="block text-sm font-medium text-slate-700" htmlFor="pv-ann">Approved announcement</label>
                  <SelectInput id="pv-ann" value={preview.announcementId} onChange={(e) => setPreview({ announcementId: e.target.value, screenId: '' })}>
                    <option value="">— Choose —</option>
                    {(anns.data || []).map((a) => <option key={a._id} value={a._id}>{a.title} ({a.status})</option>)}
                  </SelectInput>
                  <label className="block text-sm font-medium text-slate-700" htmlFor="pv-screen">Screen (approved for this announcement)</label>
                  <SelectInput id="pv-screen" value={preview.screenId} onChange={(e) => setPreview((p) => ({ ...p, screenId: e.target.value }))} disabled={!ann}>
                    <option value="">— Choose —</option>
                    {approvedScreens.map((t) => {
                      const info = s.screens.find((x) => x._id === t._id);
                      return <option key={t._id} value={t._id}>{info?.name || t.name || t._id}{info && (info.integrationMode === 'simulated' || info.gateway?.isSimulated) ? ' — simulator' : ''}</option>;
                    })}
                  </SelectInput>
                  {sendMsg && <Notice type={sendMsg.ok ? 'success' : 'error'}>{sendMsg.text}</Notice>}
                  <Button type="button" onClick={send} loading={sending} disabled={!preview.announcementId || !preview.screenId}>
                    <Send className="h-4 w-4" aria-hidden /> Send to screen
                  </Button>
                  <p className="text-[11px] text-slate-500">Only announcements approved by the Principal appear here. A second job for the same screen is refused while one is still in progress.</p>
                </div>
                <div>
                  {previewItem ? (
                    <>
                      <LedPreview item={previewItem} screens={screen ? [{ ...screen, name: screen.name }] : []} />
                      <p className="mt-2 text-[11px] text-slate-500">Browser preview. The physical board may render fonts, colours and Telugu text differently.</p>
                    </>
                  ) : (
                    <EmptyState title="Nothing to preview" description="Choose an approved announcement to see how it looks on the LED panel." />
                  )}
                </div>
              </div>
            </Card>
          )}

          <Card
            title="LED jobs"
            action={
              <Button type="button" variant="secondary" className="!px-2.5 !py-1.5 text-xs" onClick={() => { jobs.reload(); summary.reload(); }}>
                <RefreshCw className="h-3.5 w-3.5" aria-hidden /> Refresh
              </Button>
            }
          >
            <div className="mb-3 inline-flex rounded-lg bg-slate-100 p-1" role="tablist" aria-label="Job lists">
              {TABS.map((t) => (
                <button key={t.id} type="button" role="tab" aria-selected={tab === t.id} onClick={() => setParam('tab', t.id)} className={`rounded-md px-3 py-1.5 text-xs font-medium sm:text-sm ${tab === t.id ? 'bg-white text-navy-900 shadow-sm' : 'text-slate-600'}`}>
                  {t.label}
                </button>
              ))}
            </div>
            <div className="grid gap-4 lg:grid-cols-5">
              <div className="lg:col-span-3">
                {jobs.loading && <LoadingState label="Loading jobs…" />}
                {jobs.error && <ErrorState error={jobs.error} onRetry={jobs.reload} />}
                {jobs.data && jobs.data.length === 0 && <p className="text-sm text-slate-500">No jobs in this list.</p>}
                {jobs.data && jobs.data.length > 0 && (
                  <ul className="divide-y divide-slate-100">
                    {jobs.data.map((j) => (
                      <li key={j._id}>
                        <button type="button" onClick={() => setParam('job', j._id)} className={`flex w-full flex-wrap items-center gap-x-3 gap-y-1 px-2 py-2.5 text-left text-sm hover:bg-slate-50 ${selectedJob === j._id ? 'bg-navy-50' : ''}`}>
                          <JobBadge job={j} />
                          <span className="min-w-0 flex-1 truncate font-medium text-slate-800">{j.announcement?.title}</span>
                          <span className="text-xs text-slate-500">{j.screen?.name} · {timeAgo(j.updatedAt)}</span>
                          {j.errorCode && <span className="w-full text-xs text-red-700">{j.errorCode}: {j.errorMessage}</span>}
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
              <div className="lg:col-span-2">
                {selectedJob ? (
                  <div className="rounded-xl p-4 ring-1 ring-slate-200">
                    <JobDetail id={selectedJob} canRetry={canPublish} onChanged={(newId) => { setParam('job', newId); jobs.reload(); summary.reload(); }} />
                  </div>
                ) : (
                  <p className="flex items-center gap-2 rounded-xl px-4 py-6 text-sm text-slate-500 ring-1 ring-dashed ring-slate-200"><AlertTriangle className="h-4 w-4" aria-hidden /> Select a job to see its full delivery evidence.</p>
                )}
              </div>
            </div>
          </Card>
        </>
      )}
    </div>
  );
}
