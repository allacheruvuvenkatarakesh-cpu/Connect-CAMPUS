import { Check, ChevronRight, History, Siren, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { approvalsApi, emergencyApi } from '../../api/endpoints.js';
import { useToast } from '../../components/ui/ToastContext.js';
import { useApi } from '../../hooks/useApi.js';
import { useLiveEvent } from '../../realtime/RealtimeContext.js';
import { formatWhen } from '../../mobile/i18n.js';
import { useMobile } from '../../mobile/MobileContext.js';
import { CategoryTag, Empty, ErrorBlock, PageHeader, SkeletonList, btnDanger, btnPrimary, btnSecondary, card, input } from '../../mobile/ui.jsx';

/**
 * Phase 10: Principal (and authorised Super Admin) — review, approve or reject on the phone.
 * Uses the existing approval APIs, so every rule (no self-approval, expiry, emergency
 * authorisation) is enforced by the server exactly as on the web.
 */
export default function MobileApprovalsPage() {
  const toast = useToast();
  const { t, lang, online } = useMobile();
  const [params] = useSearchParams();
  const focus = params.get('focus');
  const [open, setOpen] = useState(focus);
  const [mode, setMode] = useState(null); // { id, kind: 'approve' | 'reject' }
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const pending = useApi(({ signal }) => approvalsApi.pending({ sort: 'priority', limit: 30 }, { signal }), [online]);
  const emergencies = useApi(({ signal }) => emergencyApi.list({ status: 'pending_approval,approved', limit: 20 }, { signal }), [online]);
  useLiveEvent(['announcement:submitted', 'emergency:created'], () => {
    pending.reload();
    emergencies.reload();
  });
  useEffect(() => setOpen(focus), [focus]);

  const act = async (a) => {
    setBusy(true);
    try {
      if (mode.kind === 'approve') await approvalsApi.approve(a._id, text.trim());
      else await approvalsApi.reject(a._id, text.trim());
      toast.success(mode.kind === 'approve' ? t('approved') : t('rejected'));
      setMode(null);
      setText('');
      pending.reload();
    } catch (err) {
      toast.error(err?.details?.[0]?.message || err?.message || t('errorGeneric'));
    } finally {
      setBusy(false);
    }
  };

  const alerts = emergencies.data || [];
  return (
    <div className="space-y-5">
      <PageHeader
        title={t('approvalsTitle')}
        right={
          <Link to="/approvals/history" className="inline-flex h-11 w-11 items-center justify-center rounded-full text-slate-600 dark:text-slate-300" aria-label={t('approvalHistory')}>
            <History className="h-5 w-5" aria-hidden />
          </Link>
        }
      />
      {!online && <ErrorBlock error={{ code: 'NETWORK_ERROR' }} />}

      {online && alerts.length > 0 && (
        <section aria-labelledby="em-h">
          <h2 id="em-h" className="mb-2 text-sm font-semibold uppercase tracking-wide text-red-700 dark:text-red-400">{t('emergencyPending')}</h2>
          <ul className="space-y-2">
            {alerts.map((e) => (
              <li key={e._id}>
                <Link to={`/emergency/${e._id}`} className="flex min-h-16 items-center gap-3 rounded-2xl bg-red-50 p-3.5 ring-1 ring-red-200 dark:bg-red-500/10 dark:ring-red-500/30">
                  <Siren className="h-6 w-6 shrink-0 text-red-600" aria-hidden />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold">{e.title}</span>
                    <span className="block text-xs text-red-800 dark:text-red-300">
                      {e.severity} · {e.status === 'approved' ? t('approved') : t('st_pending')} · {t('openEmergency')}
                    </span>
                  </span>
                  <ChevronRight className="h-5 w-5 text-red-400" aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {online && pending.loading && !pending.data && <SkeletonList />}
      {online && pending.error && <ErrorBlock error={pending.error} onRetry={pending.reload} />}
      {online && pending.data?.length === 0 && <Empty text={t('noPending')} icon={Check} />}
      <ul className="space-y-3">
        {(online ? pending.data || [] : []).map((a) => {
          const expanded = open === a._id;
          return (
            <li key={a._id} className={`${card} overflow-hidden ${a.isEmergency ? 'ring-red-300' : ''}`}>
              <button type="button" onClick={() => setOpen(expanded ? null : a._id)} aria-expanded={expanded} className="block w-full p-4 text-left">
                <div className="flex items-center gap-2">
                  <CategoryTag category={a.category} />
                  {a.priority !== 'normal' && <span className="text-[11px] font-semibold uppercase text-orange-700 dark:text-orange-300">{a.priority}</span>}
                  <span className="ml-auto text-xs text-slate-500 dark:text-slate-400">{formatWhen(a.submittedAt, lang)}</span>
                </div>
                <h3 className="mt-2 text-[15px] font-semibold leading-snug">{a.title}</h3>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  {a.createdBy?.name}
                  {a.department?.name ? ` · ${a.department.name}` : ''}
                </p>
              </button>
              {expanded && (
                <div className="border-t border-slate-100 p-4 dark:border-slate-800">
                  <p className="whitespace-pre-line text-[15px] leading-relaxed">{a.content?.text || a.description}</p>
                  <dl className="mt-3 grid grid-cols-2 gap-2 text-xs text-slate-600 dark:text-slate-300">
                    <div><dt className="text-slate-400">Start</dt><dd>{formatWhen(a.startAt, lang)}</dd></div>
                    <div><dt className="text-slate-400">End</dt><dd>{formatWhen(a.endAt, lang)}</dd></div>
                    <div className="col-span-2"><dt className="text-slate-400">{t('screens')}</dt><dd>{(a.targetScreens || []).map((s) => s.name).join(', ') || '—'}</dd></div>
                  </dl>
                  {a.generatedByAI && <p className="mt-2 text-xs text-violet-700 dark:text-violet-300">AI-assisted text — reviewed by the author before submission.</p>}
                  {mode?.id === a._id ? (
                    <div className="mt-3">
                      <label className="text-sm font-medium" htmlFor={`txt-${a._id}`}>{mode.kind === 'reject' ? t('rejectReason') : 'Comment (optional)'}</label>
                      <textarea id={`txt-${a._id}`} rows={3} value={text} onChange={(e) => setText(e.target.value)} className={`${input} mt-1 py-2`} maxLength={500} />
                      <div className="mt-2 grid grid-cols-2 gap-2">
                        <button type="button" className={btnSecondary} onClick={() => setMode(null)}>{t('cancel')}</button>
                        <button type="button" disabled={busy || (mode.kind === 'reject' && text.trim().length < 5)} onClick={() => act(a)} className={mode.kind === 'reject' ? btnDanger : btnPrimary}>
                          {mode.kind === 'reject' ? t('reject') : t('approve')}
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="mt-4 grid grid-cols-2 gap-2">
                      <button type="button" disabled={!a.actions?.canReject} onClick={() => { setMode({ id: a._id, kind: 'reject' }); setText(''); }} className={btnSecondary}>
                        <X className="h-4 w-4" aria-hidden /> {t('reject')}
                      </button>
                      <button type="button" disabled={!a.actions?.canApprove} onClick={() => { setMode({ id: a._id, kind: 'approve' }); setText(''); }} className={btnPrimary}>
                        <Check className="h-4 w-4" aria-hidden /> {t('approve')}
                      </button>
                    </div>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
