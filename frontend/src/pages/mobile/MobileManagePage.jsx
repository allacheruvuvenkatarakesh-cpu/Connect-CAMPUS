import { Pencil, Plus, Send, Sparkles } from 'lucide-react';
import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { announcementsApi } from '../../api/endpoints.js';
import { useAuth } from '../../auth/useAuth.js';
import { useToast } from '../../components/ui/ToastContext.js';
import { useApi } from '../../hooks/useApi.js';
import { formatWhen } from '../../mobile/i18n.js';
import { useMobile } from '../../mobile/MobileContext.js';
import { CategoryTag, Chip, Empty, ErrorBlock, PageHeader, SkeletonList, StatusPill, btnPrimary, btnSecondary, card } from '../../mobile/ui.jsx';

const STATUS_FILTERS = ['', 'draft', 'pending', 'rejected', 'approved', 'published'];

/**
 * Phase 10: Staff and HOD — own announcements (create, submit, track approval) and, for HODs, a
 * READ-ONLY review of their department's submissions. Writing uses the existing announcement form
 * (it is responsive); submitting goes through the normal approval workflow.
 */
export default function MobileManagePage() {
  const { can } = useAuth();
  const toast = useToast();
  const { t, lang, online } = useMobile();
  const [params, setParams] = useSearchParams();
  const isHod = can('announcements:read_department');
  const tab = isHod && params.get('tab') === 'department' ? 'department' : 'mine';
  const [status, setStatus] = useState('');
  const { data, loading, error, reload } = useApi(
    ({ signal }) => announcementsApi.list({ ...(tab === 'mine' ? { mine: 'true' } : { department: 'mine' }), ...(status ? { status } : {}), sort: 'updated', limit: 30 }, { signal }),
    [tab, status, online],
  );

  const submit = async (a) => {
    try {
      await announcementsApi.submit(a._id);
      toast.success(t('submitted'));
      reload();
    } catch (err) {
      toast.error(err?.details?.[0]?.message || err?.message || t('errorGeneric'));
    }
  };

  return (
    <div>
      <PageHeader title={t('manageTitle')} />
      <div className="mb-3 grid grid-cols-2 gap-2">
        <Link to="/announcements/new" className={btnPrimary}>
          <Plus className="h-4 w-4" aria-hidden /> {t('newAnnouncement')}
        </Link>
        {can('ai:use') ? (
          <Link to="/announcements/ai" className={btnSecondary}>
            <Sparkles className="h-4 w-4" aria-hidden /> AI
          </Link>
        ) : (
          <span />
        )}
      </div>
      {isHod && (
        <div className="mb-3 flex gap-2" role="tablist">
          <Chip active={tab === 'mine'} onClick={() => setParams({}, { replace: true })}>{t('mineTab')}</Chip>
          <Chip active={tab === 'department'} onClick={() => setParams({ tab: 'department' }, { replace: true })}>{t('departmentTab')}</Chip>
        </div>
      )}
      <div className="no-scrollbar -mx-4 mb-3 flex gap-2 overflow-x-auto px-4 pb-1">
        {STATUS_FILTERS.map((s) => (
          <Chip key={s || 'all'} active={status === s} onClick={() => setStatus(s)}>{s ? t(`st_${s}`) : t('filterAll')}</Chip>
        ))}
      </div>
      {!online && <ErrorBlock error={{ code: 'NETWORK_ERROR' }} onRetry={reload} />}
      {online && loading && !data && <SkeletonList />}
      {online && error && <ErrorBlock error={error} onRetry={reload} />}
      {online && data?.length === 0 && <Empty text={t('emptyFeed')} />}
      <ul className="space-y-3">
        {(online ? data || [] : []).map((a) => (
          <li key={a._id} className={`${card} p-4`}>
            <Link to={`/m/announcements/${a._id}`} className="block">
              <div className="flex flex-wrap items-center gap-2">
                <StatusPill status={a.status} />
                <CategoryTag category={a.category} />
                <span className="ml-auto text-xs text-slate-500 dark:text-slate-400">{formatWhen(a.updatedAt, lang)}</span>
              </div>
              <h3 className="mt-2 text-[15px] font-semibold leading-snug">{a.title}</h3>
              {tab === 'department' && a.createdBy?.name && <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{t('author', { name: a.createdBy.name })}</p>}
              {a.status === 'rejected' && a.rejectionReason && <p className="mt-2 rounded-lg bg-red-50 p-2 text-sm text-red-800 dark:bg-red-500/10 dark:text-red-200">{t('rejectionReason', { reason: a.rejectionReason })}</p>}
            </Link>
            {(a.actions?.canEdit || a.actions?.canSubmit) && (
              <div className="mt-3 grid grid-cols-2 gap-2">
                {a.actions.canEdit && (
                  <Link to={`/announcements/${a._id}/edit`} className={btnSecondary}>
                    <Pencil className="h-4 w-4" aria-hidden /> {t('editOnFullSite')}
                  </Link>
                )}
                {a.actions.canSubmit && (
                  <button type="button" onClick={() => submit(a)} className={btnPrimary}>
                    <Send className="h-4 w-4" aria-hidden /> {t('submitForApproval')}
                  </button>
                )}
              </div>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
