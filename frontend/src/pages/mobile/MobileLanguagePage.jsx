import { Check } from 'lucide-react';
import { useLocation, useNavigate } from 'react-router-dom';
import { LANGUAGES } from '../../mobile/i18n.js';
import { useMobile } from '../../mobile/MobileContext.js';
import { PageHeader, btnPrimary, card } from '../../mobile/ui.jsx';

/** Phase 10: language selection (shown once on first start, and from Settings). */
export default function MobileLanguagePage() {
  const { t, lang, setLang } = useMobile();
  const navigate = useNavigate();
  const location = useLocation();
  const firstRun = Boolean(location.state?.firstRun);
  const done = () => {
    setLang(lang); // records the choice even when the default is kept
    navigate(firstRun ? location.state?.from?.pathname || '/m' : '/m/settings', { replace: firstRun });
  };
  return (
    <div>
      <PageHeader title={t('chooseLanguage')} back={!firstRun} subtitle={t('languageHelp')} />
      <div className={`${card} divide-y divide-slate-100 dark:divide-slate-800`} role="radiogroup" aria-label={t('language')}>
        {LANGUAGES.map((l) => (
          <button
            key={l.code}
            type="button"
            role="radio"
            aria-checked={lang === l.code}
            onClick={() => setLang(l.code)}
            className="flex min-h-16 w-full items-center gap-4 px-4 text-left"
          >
            <span className={`flex h-11 w-11 items-center justify-center rounded-full text-lg font-bold ${lang === l.code ? 'bg-navy-900 text-white dark:bg-sky-500 dark:text-slate-950' : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'}`} aria-hidden>
              {l.code === 'te' ? 'తె' : 'En'}
            </span>
            <span className="flex-1">
              <span className="block text-base font-semibold">{l.native}</span>
              <span className="block text-xs text-slate-500 dark:text-slate-400">{l.label}</span>
            </span>
            {lang === l.code && <Check className="h-5 w-5 text-emerald-600" aria-hidden />}
          </button>
        ))}
      </div>
      <p className="mt-4 rounded-xl bg-white p-3 text-sm text-slate-600 ring-1 ring-slate-200 dark:bg-slate-900 dark:text-slate-300 dark:ring-slate-800">
        {lang === 'te' ? 'ప్రకటనకు తెలుగు రూపం ఉంటే అది చూపిస్తాం; లేకపోతే రచయిత రాసిన భాషలోనే చూపిస్తాం.' : 'Announcements are shown in Telugu when the author provided a Telugu version; otherwise in the language they were written in.'}
      </p>
      <button type="button" onClick={done} className={`${btnPrimary} mt-6 w-full`}>
        {t('continue')}
      </button>
    </div>
  );
}
