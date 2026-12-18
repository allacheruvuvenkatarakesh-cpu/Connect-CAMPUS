import {
  AlertTriangle,
  Bookmark,
  BookmarkCheck,
  ChevronLeft,
  CloudOff,
  ImageIcon,
  Inbox,
  Loader2,
  RefreshCw,
  Siren,
  Video,
} from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { formatWhen } from './i18n.js';
import { useMobile } from './MobileContext.js';
import { CATEGORY_STYLE, STATUS_STYLE, itemMode, localized } from './mobileMeta.js';

/** Phase 10: shared building blocks of the mobile screens (mobile-first, light + dark, ≥44 px targets). */

export const card = 'rounded-2xl bg-white shadow-sm ring-1 ring-slate-200/70 dark:bg-slate-900 dark:ring-slate-800';
export const btnPrimary =
  'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-navy-900 px-4 text-sm font-semibold text-white active:scale-[0.98] disabled:opacity-50 dark:bg-sky-500 dark:text-slate-950';
export const btnSecondary =
  'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-white px-4 text-sm font-semibold text-slate-800 ring-1 ring-slate-300 active:scale-[0.98] disabled:opacity-50 dark:bg-slate-800 dark:text-slate-100 dark:ring-slate-700';
export const btnDanger =
  'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-red-600 px-4 text-sm font-semibold text-white active:scale-[0.98] disabled:opacity-50';
export const input =
  'block w-full min-h-11 rounded-xl border-0 bg-white px-3.5 text-[15px] text-slate-900 ring-1 ring-slate-300 placeholder:text-slate-400 focus:ring-2 focus:ring-navy-600 dark:bg-slate-900 dark:text-slate-100 dark:ring-slate-700 dark:focus:ring-sky-400';

export function PageHeader({ title, back = false, right = null, subtitle = null }) {
  const navigate = useNavigate();
  const { t } = useMobile();
  return (
    <div className="mb-3 flex items-center gap-2">
      {back && (
        <button type="button" onClick={() => (window.history.length > 1 ? navigate(-1) : navigate('/m'))} className="-ml-2 inline-flex h-11 w-11 items-center justify-center rounded-full text-slate-700 active:bg-slate-200 dark:text-slate-200 dark:active:bg-slate-800" aria-label={t('back')}>
          <ChevronLeft className="h-6 w-6" aria-hidden />
        </button>
      )}
      <div className="min-w-0 flex-1">
        <h1 className="truncate text-xl font-bold tracking-tight text-slate-900 dark:text-white">{title}</h1>
        {subtitle && <p className="truncate text-xs text-slate-500 dark:text-slate-400">{subtitle}</p>}
      </div>
      {right}
    </div>
  );
}

export function OfflineNotice({ cachedAt }) {
  const { t, lang } = useMobile();
  return (
    <div role="status" className="mb-3 flex items-start gap-2 rounded-xl bg-amber-50 px-3 py-2.5 text-sm text-amber-900 ring-1 ring-amber-200 dark:bg-amber-500/10 dark:text-amber-200 dark:ring-amber-500/30">
      <CloudOff className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
      <span>
        {t('offlineBanner')}
        {cachedAt ? <span className="block text-xs opacity-80">{t('savedAt', { time: formatWhen(cachedAt, lang) })}</span> : null}
      </span>
    </div>
  );
}

export function Chip({ active, onClick, children, className = '' }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-sm font-medium transition ${
        active ? 'bg-navy-900 text-white dark:bg-sky-500 dark:text-slate-950' : 'bg-white text-slate-700 ring-1 ring-slate-200 dark:bg-slate-900 dark:text-slate-300 dark:ring-slate-700'
      } ${className}`}
    >
      {children}
    </button>
  );
}

export function CategoryTag({ category }) {
  const { t } = useMobile();
  return <span className={`inline-flex items-center rounded-md px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide ${CATEGORY_STYLE[category] || CATEGORY_STYLE.general}`}>{t(`cat_${category}`)}</span>;
}

export function StatusPill({ status }) {
  const { t } = useMobile();
  return <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${STATUS_STYLE[status] || STATUS_STYLE.draft}`}>{t(`st_${status}`)}</span>;
}

/** One announcement in a list. Emergencies from an offline copy are muted and say they are not live. */
export function AnnouncementCard({ item, fromCache = false, onToggleSave }) {
  const { t, lang } = useMobile();
  const { title, summary } = localized(item, lang);
  const mode = itemMode(item, { fromCache });
  const frame =
    mode === 'emergency'
      ? 'bg-red-50 ring-red-300 dark:bg-red-500/10 dark:ring-red-500/40'
      : 'bg-white ring-slate-200/70 dark:bg-slate-900 dark:ring-slate-800';
  return (
    <article className={`relative rounded-2xl p-4 shadow-sm ring-1 ${frame}`}>
      <Link to={`/m/announcements/${item._id}`} className="block after:absolute after:inset-0" aria-label={title}>
        <div className="flex items-center gap-2">
          <CategoryTag category={item.category} />
          {!item.isRead && <span className="inline-flex h-2 w-2 rounded-full bg-sky-500" aria-label={t('newBadge')} />}
          {item.mediaType === 'image' && <ImageIcon className="h-3.5 w-3.5 text-slate-400" aria-hidden />}
          {item.mediaType === 'video' && <Video className="h-3.5 w-3.5 text-slate-400" aria-hidden />}
          <span className="ml-auto text-xs text-slate-500 dark:text-slate-400">{formatWhen(item.publishedAt, lang)}</span>
        </div>
        <h3 className={`mt-2 pr-9 text-[15px] leading-snug ${item.isRead ? 'font-medium' : 'font-bold'} text-slate-900 dark:text-white`}>{title}</h3>
        {summary && <p className="mt-1 line-clamp-2 pr-9 text-sm text-slate-600 dark:text-slate-300">{summary}</p>}
        {item.department && <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">{item.department.name}</p>}
        {mode === 'emergency_cached' && (
          <p className="mt-2 flex items-start gap-1.5 text-xs font-medium text-amber-800 dark:text-amber-300">
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
            {t('emergencyCached')}
          </p>
        )}
      </Link>
      {onToggleSave && (
        <button
          type="button"
          onClick={() => onToggleSave(item)}
          className="absolute right-2 top-10 z-10 inline-flex h-11 w-11 items-center justify-center rounded-full text-slate-500 active:bg-slate-100 dark:text-slate-400 dark:active:bg-slate-800"
          aria-label={item.isSaved ? t('savedItem') : t('saveItem')}
          aria-pressed={item.isSaved}
        >
          {item.isSaved ? <BookmarkCheck className="h-5 w-5 text-navy-700 dark:text-sky-400" aria-hidden /> : <Bookmark className="h-5 w-5" aria-hidden />}
        </button>
      )}
    </article>
  );
}

export function SkeletonList({ rows = 4 }) {
  return (
    <div className="space-y-3" aria-hidden>
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className={`${card} animate-pulse p-4`}>
          <div className="h-3 w-20 rounded bg-slate-200 dark:bg-slate-700" />
          <div className="mt-3 h-4 w-4/5 rounded bg-slate-200 dark:bg-slate-700" />
          <div className="mt-2 h-3 w-3/5 rounded bg-slate-100 dark:bg-slate-800" />
        </div>
      ))}
    </div>
  );
}

export function Empty({ text, icon: Icon = Inbox }) {
  return (
    <div className="flex flex-col items-center px-6 py-14 text-center text-sm text-slate-500 dark:text-slate-400">
      <Icon className="mb-3 h-10 w-10 text-slate-300 dark:text-slate-600" aria-hidden />
      {text}
    </div>
  );
}

export function ErrorBlock({ error, onRetry }) {
  const { t } = useMobile();
  const offline = error?.code === 'NETWORK_ERROR' || error?.code === 'TIMEOUT';
  return (
    <div role="alert" className="rounded-2xl bg-red-50 p-4 text-sm text-red-800 ring-1 ring-red-200 dark:bg-red-500/10 dark:text-red-200 dark:ring-red-500/30">
      <p className="font-semibold">{offline ? t('offline') : t('errorGeneric')}</p>
      {!offline && error?.message && <p className="mt-1">{error.message}</p>}
      {onRetry && (
        <button type="button" onClick={onRetry} className={`${btnSecondary} mt-3`}>
          <RefreshCw className="h-4 w-4" aria-hidden /> {t('retry')}
        </button>
      )}
    </div>
  );
}

export function Spinner({ label }) {
  return (
    <div role="status" className="flex items-center justify-center gap-2 py-12 text-sm text-slate-500 dark:text-slate-400">
      <Loader2 className="h-5 w-5 animate-spin" aria-hidden /> {label}
    </div>
  );
}

export function Switch({ checked, onChange, disabled = false, label, description }) {
  return (
    <label className={`flex min-h-12 items-center gap-3 py-2 ${disabled ? 'opacity-60' : ''}`}>
      <span className="flex-1">
        <span className="block text-[15px] text-slate-800 dark:text-slate-100">{label}</span>
        {description && <span className="block text-xs text-slate-500 dark:text-slate-400">{description}</span>}
      </span>
      <input type="checkbox" role="switch" className="peer sr-only" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
      <span aria-hidden className="relative h-7 w-12 shrink-0 rounded-full bg-slate-300 transition peer-checked:bg-emerald-500 peer-focus-visible:ring-2 peer-focus-visible:ring-sky-400 dark:bg-slate-700 after:absolute after:left-0.5 after:top-0.5 after:h-6 after:w-6 after:rounded-full after:bg-white after:shadow after:transition peer-checked:after:translate-x-5" />
    </label>
  );
}

/** Live emergency alerts — only from a fresh server response. */
export function EmergencyLive({ alerts, servedAt }) {
  const { t, lang } = useMobile();
  return (
    <section aria-live="assertive" className="space-y-2">
      {alerts.map((a) => (
        <div key={a._id} className="rounded-2xl bg-red-600 p-4 text-white shadow-lg shadow-red-600/30">
          <p className="flex items-center gap-2 text-xs font-bold tracking-widest">
            <Siren className="h-4 w-4 animate-pulse" aria-hidden /> {t('emergencyLive')}
            <span className="ml-auto rounded bg-white/20 px-1.5 py-0.5 text-[10px] uppercase">{a.severity}</span>
          </p>
          <h2 className="mt-2 text-lg font-bold leading-snug">{a.title}</h2>
          <p className="mt-1 text-sm text-red-50">{a.message}</p>
          <p className="mt-2 text-xs text-red-100">
            {t('emergencyUntil', { time: formatWhen(a.endAt, lang) })} · {t('checkedAt', { time: formatWhen(servedAt, lang) })}
          </p>
        </div>
      ))}
    </section>
  );
}

export function EmergencyUnknown() {
  const { t } = useMobile();
  return (
    <div role="status" className="flex items-start gap-2 rounded-2xl bg-slate-100 p-3 text-sm text-slate-700 ring-1 ring-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:ring-slate-700">
      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" aria-hidden />
      {t('emergencyOfflineNotice')}
    </div>
  );
}
