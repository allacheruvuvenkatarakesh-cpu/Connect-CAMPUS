import { Eye, EyeOff, Languages, Loader2 } from 'lucide-react';
import { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../auth/useAuth.js';
import { LANGUAGES } from '../../mobile/i18n.js';
import { useMobile } from '../../mobile/MobileContext.js';
import { btnPrimary, input } from '../../mobile/ui.jsx';
import { Splash } from './MobileShell.jsx';

/** Phase 10: mobile sign-in (same secure session as the web app: memory access token + httpOnly refresh cookie). */
export default function MobileLoginPage() {
  const { status, login, sessionMessage } = useAuth();
  const { t, lang, setLang, online } = useMobile();
  const navigate = useNavigate();
  const location = useLocation();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  if (status === 'loading') return <Splash />;
  if (status === 'authenticated') return <Navigate to={location.state?.from?.pathname?.startsWith('/m') ? location.state.from.pathname : '/m'} replace />;

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      await login(email.trim(), password);
      navigate(location.state?.from?.pathname?.startsWith('/m') ? location.state.from.pathname : '/m', { replace: true });
    } catch (err) {
      setError(err?.code === 'NETWORK_ERROR' ? t('offline') : err?.message || t('errorGeneric'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex min-h-dvh flex-col bg-navy-900 dark:bg-slate-950">
      <div className="pt-safe flex justify-end px-4 pt-3">
        <button
          type="button"
          onClick={() => setLang(lang === 'en' ? 'te' : 'en')}
          className="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-white/10 px-3.5 text-sm font-medium text-white"
          aria-label={t('language')}
        >
          <Languages className="h-4 w-4" aria-hidden />
          {LANGUAGES.find((l) => l.code !== lang).native}
        </button>
      </div>
      <div className="flex flex-col items-center px-8 pb-8 pt-6 text-center text-white">
        <img src="/pwa-192.png" alt="" className="h-16 w-16 rounded-2xl" />
        <h1 className="mt-4 text-2xl font-bold tracking-tight">CampusConnect</h1>
        <p className="mt-1 text-sm text-navy-200">{t('tagline')}</p>
      </div>
      <form onSubmit={submit} className="flex-1 rounded-t-3xl bg-slate-50 px-6 pb-10 pt-8 dark:bg-slate-900" noValidate>
        {sessionMessage && <p className="mb-4 rounded-xl bg-sky-50 p-3 text-sm text-sky-900 ring-1 ring-sky-200 dark:bg-sky-500/10 dark:text-sky-200 dark:ring-sky-500/30">{sessionMessage}</p>}
        {!online && <p className="mb-4 rounded-xl bg-amber-50 p-3 text-sm text-amber-900 ring-1 ring-amber-200">{t('offline')}</p>}
        <label className="block text-sm font-medium text-slate-700 dark:text-slate-300" htmlFor="m-email">
          {t('email')}
        </label>
        <input id="m-email" type="email" inputMode="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} className={`${input} mt-1.5`} />
        <label className="mt-4 block text-sm font-medium text-slate-700 dark:text-slate-300" htmlFor="m-password">
          {t('password')}
        </label>
        <div className="relative mt-1.5">
          <input id="m-password" type={show ? 'text' : 'password'} autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} className={`${input} pr-12`} />
          <button type="button" onClick={() => setShow((v) => !v)} className="absolute inset-y-0 right-0 inline-flex w-12 items-center justify-center text-slate-500" aria-label={show ? 'Hide password' : 'Show password'}>
            {show ? <EyeOff className="h-5 w-5" aria-hidden /> : <Eye className="h-5 w-5" aria-hidden />}
          </button>
        </div>
        {error && (
          <p role="alert" className="mt-4 rounded-xl bg-red-50 p-3 text-sm text-red-800 ring-1 ring-red-200 dark:bg-red-500/10 dark:text-red-200">
            {error}
          </p>
        )}
        <button type="submit" disabled={busy || !email || !password || !online} className={`${btnPrimary} mt-6 w-full text-base`}>
          {busy && <Loader2 className="h-5 w-5 animate-spin" aria-hidden />}
          {busy ? t('signingIn') : t('signIn')}
        </button>
        <Link to="/m/signup" className="mt-6 block text-center text-sm font-semibold text-navy-700 dark:text-sky-400">
          {t('noAccount')}
        </Link>
      </form>
    </div>
  );
}
