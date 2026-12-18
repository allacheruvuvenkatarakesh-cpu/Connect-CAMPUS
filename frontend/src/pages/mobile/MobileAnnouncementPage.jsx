import { AlertTriangle, Bookmark, BookmarkCheck, CircleDot, Languages, MailOpen, MonitorSmartphone, Share2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import { mobileApi } from '../../api/endpoints.js';
import { useAuth } from '../../auth/useAuth.js';
import { useToast } from '../../components/ui/ToastContext.js';
import { formatWhen } from '../../mobile/i18n.js';
import { useMobile } from '../../mobile/MobileContext.js';
import { itemMode } from '../../mobile/mobileMeta.js';
import { CategoryTag, ErrorBlock, OfflineNotice, PageHeader, Spinner, StatusPill, card } from '../../mobile/ui.jsx';
import { useOnlineData } from '../../mobile/useOnlineData.js';

/** Icon above a short label, so Telugu labels fit three in a row. */
const actionBtn =
  'flex min-h-16 flex-col items-center justify-center gap-1 rounded-xl bg-white px-1 text-center text-xs font-semibold leading-tight text-slate-800 ring-1 ring-slate-300 active:scale-[0.98] disabled:opacity-50 dark:bg-slate-800 dark:text-slate-100 dark:ring-slate-700';

const STATE_LABEL = {
  queued: 'Queued',
  gateway_received: 'Gateway received',
  accepted_by_controller: 'Controller accepted',
  display_confirmed: 'Display confirmed',
  failed: 'Failed',
  unknown: 'Unknown',
};

/** Phase 10: announcement details (marks it read; works offline from the saved copy). */
export default function MobileAnnouncementPage() {
  const { id } = useParams();
  const { user } = useAuth();
  const toast = useToast();
  const { t, lang, store, queueChange } = useMobile();
  const { data, loading, error, fromCache, cachedAt, reload, setData } = useOnlineData((cfg) => mobileApi.announcement(id, cfg), {
    deps: [id],
    load: () => {
      const c = store.loadDetail(user._id, id);
      return c ? { data: c.item, cachedAt: c.cachedAt } : null;
    },
    save: (d) => store.saveDetail(user._id, d),
  });
  const [showTe, setShowTe] = useState(lang === 'te');
  useEffect(() => setShowTe(lang === 'te'), [lang]);
  const marked = useRef(null);

  useEffect(() => {
    if (data && !data.isRead && marked.current !== data._id) {
      marked.current = data._id;
      queueChange({ id: data._id, read: true }).catch(() => {});
      setData((d) => (d ? { ...d, isRead: true } : d));
    }
  }, [data, queueChange, setData]);

  if (loading && !data) return <Spinner label={t('loading')} />;
  if (error && !data) {
    return (
      <div>
        <PageHeader title="" back />
        <ErrorBlock error={error} onRetry={reload} />
      </div>
    );
  }
  if (!data) return null;

  const hasTe = Boolean(data.te?.title || data.te?.text);
  const useTe = showTe && hasTe;
  const title = useTe ? data.te.title || data.title : data.en?.title || data.title;
  const text = useTe ? data.te.text || data.te.description : data.text;
  const description = useTe ? (data.te.description !== text ? data.te.description : '') : data.description !== data.text ? data.description : '';
  const mode = itemMode(data, { fromCache });

  const toggle = async (field, value) => {
    setData((d) => ({ ...d, [field === 'saved' ? 'isSaved' : 'isRead']: value }));
    try {
      await queueChange({ id: data._id, [field]: value });
    } catch (err) {
      setData((d) => ({ ...d, [field === 'saved' ? 'isSaved' : 'isRead']: !value }));
      toast.error(err?.message || t('errorGeneric'));
    }
  };
  const share = async () => {
    const url = `${window.location.origin}/m/announcements/${data._id}`;
    try {
      if (navigator.share) await navigator.share({ title, url }); // title + link only; the app re-checks access
      else {
        await navigator.clipboard.writeText(url);
        toast.success(url);
      }
    } catch {
      // cancelled
    }
  };

  return (
    <article>
      <PageHeader title="" back right={hasTe ? (
        <button type="button" onClick={() => setShowTe((v) => !v)} className="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-white px-3.5 text-sm font-medium ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-700">
          <Languages className="h-4 w-4" aria-hidden /> {useTe ? t('showEnglish') : t('showTelugu')}
        </button>
      ) : null} />
      {fromCache && <OfflineNotice cachedAt={cachedAt} />}
      {mode === 'emergency' && (
        <p className="mb-3 flex items-center gap-2 rounded-xl bg-red-600 px-3 py-2 text-sm font-bold text-white">
          <AlertTriangle className="h-4 w-4" aria-hidden /> {t('cat_emergency')}
        </p>
      )}
      {mode === 'emergency_cached' && (
        <p className="mb-3 flex items-start gap-2 rounded-xl bg-amber-50 px-3 py-2 text-sm font-medium text-amber-900 ring-1 ring-amber-200 dark:bg-amber-500/10 dark:text-amber-200">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden /> {t('emergencyCached')}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <CategoryTag category={data.category} />
        {data.status !== 'published' && <StatusPill status={data.status} />}
        {data.priority === 'high' && <span className="rounded-md bg-orange-100 px-2 py-0.5 text-[11px] font-semibold uppercase text-orange-800 dark:bg-orange-500/20 dark:text-orange-300">High</span>}
      </div>
      <h1 className="mt-3 text-2xl font-bold leading-tight tracking-tight" lang={useTe ? 'te' : undefined}>{title}</h1>
      <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
        {data.publishedAt && t('published', { time: formatWhen(data.publishedAt, lang) })}
        {data.endAt && <> · {t('validUntil', { time: formatWhen(data.endAt, lang) })}</>}
      </p>
      {data.department && <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{data.department.name}</p>}

      {data.mediaType === 'image' && data.mediaUrl && !fromCache && (
        <img src={data.mediaUrl} alt="" loading="lazy" decoding="async" className="mt-4 max-h-80 w-full rounded-2xl bg-slate-200 object-contain dark:bg-slate-800" />
      )}
      {data.mediaType === 'video' && data.mediaUrl && !fromCache && <video src={data.mediaUrl} controls preload="metadata" playsInline className="mt-4 w-full rounded-2xl bg-black" />}

      <div className={`${card} mt-4 p-4`}>
        <p className="whitespace-pre-line text-[16px] leading-relaxed text-slate-800 dark:text-slate-100" lang={useTe ? 'te' : undefined}>{text}</p>
        {description && <p className="mt-3 whitespace-pre-line text-sm leading-relaxed text-slate-600 dark:text-slate-300" lang={useTe ? 'te' : undefined}>{description}</p>}
      </div>
      {data.rejectionReason && (
        <p className="mt-3 rounded-xl bg-red-50 p-3 text-sm text-red-800 ring-1 ring-red-200 dark:bg-red-500/10 dark:text-red-200">{t('rejectionReason', { reason: data.rejectionReason })}</p>
      )}

      <div className="mt-4 grid grid-cols-3 gap-2">
        <button type="button" onClick={() => toggle('saved', !data.isSaved)} aria-pressed={data.isSaved} className={actionBtn}>
          {data.isSaved ? <BookmarkCheck className="h-5 w-5 text-navy-700 dark:text-sky-400" aria-hidden /> : <Bookmark className="h-5 w-5" aria-hidden />}
          {data.isSaved ? t('savedItem') : t('saveItem')}
        </button>
        <button type="button" onClick={() => toggle('read', false)} disabled={!data.isRead} className={actionBtn}>
          <MailOpen className="h-5 w-5" aria-hidden /> {t('markUnread')}
        </button>
        <button type="button" onClick={share} className={actionBtn}>
          <Share2 className="h-5 w-5" aria-hidden /> {t('share')}
        </button>
      </div>

      <p className="mt-4 text-xs text-slate-500 dark:text-slate-400">
        {data.author && t('author', { name: data.author })}
        {data.approvedBy && <> · {t('approvedBy', { name: data.approvedBy })}</>}
      </p>

      {data.delivery && !fromCache && (
        <section className={`${card} mt-4 p-4`} aria-labelledby="delivery-h">
          <h2 id="delivery-h" className="flex items-center gap-2 text-sm font-semibold">
            <MonitorSmartphone className="h-4 w-4" aria-hidden /> {t('deliveryStatus')}
          </h2>
          <ul className="mt-2 divide-y divide-slate-100 text-sm dark:divide-slate-800">
            {data.delivery.screens.map((s) => (
              <li key={s.screen._id} className="flex items-center gap-2 py-2">
                <CircleDot className={`h-4 w-4 ${s.state === 'failed' ? 'text-red-500' : s.state === 'unknown' ? 'text-amber-500' : 'text-emerald-500'}`} aria-hidden />
                <span className="flex-1">{s.screen.name}</span>
                <span className="text-xs text-slate-600 dark:text-slate-300">{STATE_LABEL[s.state] || s.state}{s.isSimulated ? ` · ${t('simulated')}` : ''}</span>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
            {data.delivery.physicalDisplayConfirmed ? t('deliveryConfirmed') : data.delivery.simulatedOnly ? t('deliverySimulated') : t('deliveryNotConfirmed')}
          </p>
        </section>
      )}
    </article>
  );
}
