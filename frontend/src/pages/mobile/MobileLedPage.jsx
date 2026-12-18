import { CircleDot, RotateCcw, Router } from 'lucide-react';
import { useState } from 'react';
import { ledApi } from '../../api/endpoints.js';
import { useAuth } from '../../auth/useAuth.js';
import { useToast } from '../../components/ui/ToastContext.js';
import { useApi } from '../../hooks/useApi.js';
import { useLiveEvent } from '../../realtime/RealtimeContext.js';
import { formatWhen } from '../../mobile/i18n.js';
import { useMobile } from '../../mobile/MobileContext.js';
import { Chip, Empty, ErrorBlock, PageHeader, SkeletonList, btnSecondary, card } from '../../mobile/ui.jsx';

/**
 * Phase 10: LED operator monitoring on the phone — gateway status, screens, jobs in progress,
 * failures and retry (existing Phase 9 APIs; the physical board is NOT connected, results are
 * labelled simulated exactly as on the web dashboard).
 */
export default function MobileLedPage() {
  const { can } = useAuth();
  const toast = useToast();
  const { t, lang, online } = useMobile();
  const [tab, setTab] = useState('failed');
  const summary = useApi(({ signal }) => ledApi.summary({ signal }), [online]);
  const jobs = useApi(({ signal }) => ledApi.jobs(tab === 'failed' ? { state: 'failed,unknown', limit: 30 } : { pending: 'true', limit: 30 }, { signal }), [tab, online]);
  useLiveEvent(['delivery:update', 'gateway:status'], () => {
    summary.reload();
    jobs.reload();
  });
  const retry = async (job) => {
    try {
      await ledApi.retry(job._id);
      toast.success(t('retryJob'));
      jobs.reload();
      summary.reload();
    } catch (err) {
      toast.error(err?.message || t('errorGeneric'));
    }
  };
  const s = summary.data;

  return (
    <div className="space-y-4">
      <PageHeader title={t('ledTitle')} />
      {!online && <ErrorBlock error={{ code: 'NETWORK_ERROR' }} />}
      {online && summary.error && <ErrorBlock error={summary.error} onRetry={summary.reload} />}
      {s?.simulatorMode && <p className="rounded-xl bg-violet-50 p-3 text-sm font-medium text-violet-900 ring-1 ring-violet-200 dark:bg-violet-500/10 dark:text-violet-200 dark:ring-violet-500/30">{t('simulatorMode')}</p>}
      {s && (
        <>
          <section className="grid grid-cols-3 gap-2">
            <Stat label={t('pendingJobs')} value={s.pendingJobs} />
            <Stat label={t('failedJobs')} value={(s.last24h.real.failed || 0) + (s.last24h.simulated.failed || 0)} tone={(s.last24h.real.failed || 0) + (s.last24h.simulated.failed || 0) ? 'red' : ''} />
            <Stat label={t('screens')} value={s.screens.length} />
          </section>
          <section className={`${card} p-4`}>
            <h2 className="mb-2 text-sm font-semibold">{t('gateways')}</h2>
            <ul className="divide-y divide-slate-100 dark:divide-slate-800">
              {s.gateways.map((g) => (
                <li key={g._id} className="flex items-center gap-3 py-2.5">
                  <Router className="h-5 w-5 text-slate-500" aria-hidden />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">{g.name}</span>
                    <span className="block text-xs text-slate-500 dark:text-slate-400">
                      {g.isSimulated ? 'In-process' : g.lastHeartbeatAt ? formatWhen(g.lastHeartbeatAt, lang) : '—'}
                      {g.isSimulated || g.agent?.simulatedOnly ? ` · ${t('simulated')}` : ''}
                    </span>
                  </span>
                  <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold ${g.connected ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300' : 'bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-200'}`}>
                    <CircleDot className="h-3 w-3" aria-hidden /> {g.connected ? t('online') : t('offlineState')}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        </>
      )}
      {online && summary.loading && !s && <SkeletonList rows={2} />}

      <div className="flex gap-2">
        <Chip active={tab === 'failed'} onClick={() => setTab('failed')}>{t('failedJobs')}</Chip>
        <Chip active={tab === 'pending'} onClick={() => setTab('pending')}>{t('pendingJobs')}</Chip>
      </div>
      {online && jobs.error && <ErrorBlock error={jobs.error} onRetry={jobs.reload} />}
      {online && jobs.data?.length === 0 && <Empty text={tab === 'failed' ? t('noFailed') : t('noPendingJobs')} />}
      <ul className="space-y-2">
        {(online ? jobs.data || [] : []).map((j) => (
          <li key={j._id} className={`${card} p-3.5`}>
            <p className="text-sm font-semibold">{j.announcement?.title}</p>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              {j.screen?.name} · {j.stateLabel} · {formatWhen(j.updatedAt, lang)}
            </p>
            {j.errorMessage && <p className="mt-1 text-xs text-red-700 dark:text-red-300">{j.errorCode}: {j.errorMessage}</p>}
            {j.retryable && can('announcements:publish') && (
              <button type="button" onClick={() => retry(j)} className={`${btnSecondary} mt-2 w-full`}>
                <RotateCcw className="h-4 w-4" aria-hidden /> {t('retryJob')} · {t('retriesLeft', { n: j.retriesLeft })}
              </button>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

function Stat({ label, value, tone }) {
  return (
    <div className={`${card} p-3 ${tone === 'red' ? 'ring-red-200 dark:ring-red-500/40' : ''}`}>
      <p className="text-xs text-slate-500 dark:text-slate-400">{label}</p>
      <p className={`text-2xl font-bold tabular-nums ${tone === 'red' ? 'text-red-600' : ''}`}>{value ?? 0}</p>
    </div>
  );
}
