import { Search, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { mobileApi, referenceApi } from '../../api/endpoints.js';
import { useAuth } from '../../auth/useAuth.js';
import { useToast } from '../../components/ui/ToastContext.js';
import { useMobile } from '../../mobile/MobileContext.js';
import { CATEGORIES } from '../../mobile/mobileMeta.js';
import { applyOutbox } from '../../mobile/offlineStore.js';
import { AnnouncementCard, Chip, Empty, ErrorBlock, OfflineNotice, PageHeader, SkeletonList, btnSecondary, input } from '../../mobile/ui.jsx';
import { useOnlineData } from '../../mobile/useOnlineData.js';

/**
 * Phase 10: announcement feed (also the Saved screen with `saved`).
 * Filters live in the URL so the back button and shared links keep them.
 * Offline: the last loaded first page of each view is shown with its "saved at" time.
 */
export default function MobileFeedPage({ saved = false }) {
  const { user } = useAuth();
  const toast = useToast();
  const { t, online, store, queueChange } = useMobile();
  const [params, setParams] = useSearchParams();
  const scope = params.get('scope') === 'all' ? 'all' : 'for_me';
  const category = params.get('category') || '';
  const department = params.get('department') || '';
  const unread = params.get('unread') === 'true';
  const [q, setQ] = useState(params.get('search') || '');
  const search = params.get('search') || '';
  const [extra, setExtra] = useState([]); // pages loaded with "Load more"
  const [page, setPage] = useState(1);
  const [loadingMore, setLoadingMore] = useState(false);
  const [departments, setDepartments] = useState([]);

  const query = useMemo(
    () => ({ ...(saved ? { saved: 'true', scope: 'all' } : { scope }), ...(category ? { category } : {}), ...(department ? { department } : {}), ...(unread ? { unread: 'true' } : {}), ...(search ? { search } : {}), limit: 20 }),
    [saved, scope, category, department, unread, search],
  );
  const cacheKey = JSON.stringify(query);

  const { data, meta, loading, error, fromCache, cachedAt, reload, setData } = useOnlineData((cfg) => mobileApi.feed({ ...query, page: 1 }, cfg), {
    deps: [cacheKey],
    load: () => {
      const c = store.loadFeed(user._id, cacheKey);
      return c ? { data: c.items, cachedAt: c.cachedAt, meta: null } : null;
    },
    save: (items) => store.saveFeed(user._id, cacheKey, items),
  });
  useEffect(() => {
    setExtra([]);
    setPage(1);
  }, [cacheKey]);
  useEffect(() => {
    if (!saved && scope === 'all' && online) referenceApi.departments().then(({ data: d }) => setDepartments(d || [])).catch(() => {});
  }, [saved, scope, online]);

  const items = applyOutbox([...(data || []), ...extra], store.outbox(user._id)).filter((a) => !saved || a.isSaved);
  const set = (k, v) => {
    const next = new URLSearchParams(params);
    if (v) next.set(k, v);
    else next.delete(k);
    setParams(next, { replace: true });
  };

  const toggleSave = async (item) => {
    const next = !item.isSaved;
    const patch = (list) => (list || []).map((a) => (a._id === item._id ? { ...a, isSaved: next } : a));
    setData(patch);
    setExtra(patch);
    try {
      await queueChange({ id: item._id, saved: next });
    } catch (err) {
      setData((list) => (list || []).map((a) => (a._id === item._id ? { ...a, isSaved: !next } : a)));
      toast.error(err?.message || t('errorGeneric'));
    }
  };

  const loadMore = async () => {
    setLoadingMore(true);
    try {
      const { data: more } = await mobileApi.feed({ ...query, page: page + 1 });
      setExtra((e) => [...e, ...more]);
      setPage((p) => p + 1);
    } catch (err) {
      toast.error(err?.message || t('errorGeneric'));
    } finally {
      setLoadingMore(false);
    }
  };

  return (
    <div>
      <PageHeader title={saved ? t('navSaved') : t('navFeed')} />
      {!saved && (
        <>
          <form
            role="search"
            onSubmit={(e) => {
              e.preventDefault();
              set('search', q.trim());
            }}
            className="relative mb-3"
          >
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" aria-hidden />
            <input type="search" enterKeyHint="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('searchPlaceholder')} aria-label={t('searchPlaceholder')} className={`${input} pl-11 pr-11`} />
            {q && (
              <button type="button" onClick={() => { setQ(''); set('search', ''); }} className="absolute right-0 top-0 inline-flex h-11 w-11 items-center justify-center text-slate-400" aria-label={t('close')}>
                <X className="h-5 w-5" aria-hidden />
              </button>
            )}
          </form>
          <div className="mb-2 flex gap-2">
            <Chip active={scope === 'for_me'} onClick={() => set('scope', '')}>{t('forMe')}</Chip>
            <Chip active={scope === 'all'} onClick={() => set('scope', 'all')}>{t('allCampus')}</Chip>
            <Chip active={unread} onClick={() => set('unread', unread ? '' : 'true')} className="ml-auto">{t('unreadOnly')}</Chip>
          </div>
          <div className="no-scrollbar -mx-4 mb-3 flex gap-2 overflow-x-auto px-4 pb-1">
            <Chip active={!category} onClick={() => set('category', '')}>{t('allCategories')}</Chip>
            {CATEGORIES.map((c) => (
              <Chip key={c} active={category === c} onClick={() => set('category', category === c ? '' : c)}>{t(`cat_${c}`)}</Chip>
            ))}
          </div>
          {scope === 'all' && departments.length > 0 && (
            <select value={department} onChange={(e) => set('department', e.target.value)} className={`${input} mb-3`} aria-label={t('department')}>
              <option value="">{t('anyDepartment')}</option>
              {departments.map((d) => (
                <option key={d._id} value={d._id}>{d.name}</option>
              ))}
            </select>
          )}
        </>
      )}

      {fromCache && <OfflineNotice cachedAt={cachedAt} />}
      {loading && !data && <SkeletonList />}
      {error && !data && <ErrorBlock error={error} onRetry={reload} />}
      {data && items.length === 0 && <Empty text={saved ? t('emptySaved') : search ? t('emptySearch') : t('emptyFeed')} />}
      <div className="space-y-3">
        {items.map((a) => (
          <AnnouncementCard key={a._id} item={a} fromCache={fromCache} onToggleSave={toggleSave} />
        ))}
      </div>
      {!fromCache && meta && page < meta.totalPages && (
        <button type="button" onClick={loadMore} disabled={loadingMore} className={`${btnSecondary} mt-4 w-full`}>
          {loadingMore ? t('loading') : t('loadMore')}
        </button>
      )}
    </div>
  );
}
