import { Eye, EyeOff, Loader2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { authApi } from '../../api/endpoints.js';
import { useAuth } from '../../auth/useAuth.js';
import { useMobile } from '../../mobile/MobileContext.js';
import { btnPrimary, input } from '../../mobile/ui.jsx';
import { Splash } from './MobileShell.jsx';

/**
 * Student self sign-up (college email only). The server decides the role (always Student),
 * checks the email domain and the password policy; this form only helps.
 */
export default function MobileSignupPage() {
  const { status, applySession } = useAuth();
  const { t, online } = useMobile();
  const navigate = useNavigate();
  const [cfg, setCfg] = useState(null);
  const [form, setForm] = useState({ name: '', email: '', password: '', confirm: '', department: '' });
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');

  useEffect(() => {
    authApi.signupConfig().then(({ data }) => setCfg(data)).catch(() => setCfg({ enabled: false, domains: [], departments: [], failed: true }));
  }, []);

  if (status === 'loading') return <Splash />;
  if (status === 'authenticated') return <Navigate to="/m" replace />;

  const domains = (cfg?.domains || []).map((d) => `@${d}`).join(', ');
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const submit = async (e) => {
    e.preventDefault();
    setErrors({});
    setFormError('');
    if (form.password !== form.confirm) {
      setErrors({ confirm: t('passwordsDiffer') });
      return;
    }
    setBusy(true);
    try {
      const { data } = await authApi.signup({ name: form.name.trim(), email: form.email.trim(), password: form.password, ...(form.department ? { department: form.department } : {}) });
      applySession(data);
      navigate('/m', { replace: true });
    } catch (err) {
      const fields = {};
      for (const d of err?.details || []) if (d.field) fields[d.field] = fields[d.field] ? `${fields[d.field]} ${d.message}` : d.message;
      setErrors(fields);
      if (!Object.keys(fields).length) setFormError(err?.code === 'NETWORK_ERROR' ? t('offline') : err?.message || t('errorGeneric'));
    } finally {
      setBusy(false);
    }
  };
  const fieldError = (k) => errors[k] && <p className="mt-1 text-sm text-red-700 dark:text-red-300">{errors[k]}</p>;

  return (
    <div className="flex min-h-dvh flex-col bg-navy-900 dark:bg-slate-950">
      <div className="pt-safe flex flex-col items-center px-8 pb-6 pt-8 text-center text-white">
        <img src="/pwa-192.png" alt="" className="h-14 w-14 rounded-2xl" />
        <h1 className="mt-3 text-xl font-bold tracking-tight">{t('signUpTitle')}</h1>
        {cfg?.enabled && <p className="mt-1 text-sm text-navy-200">{t('signUpHelp', { domains })}</p>}
      </div>
      <div className="flex-1 rounded-t-3xl bg-slate-50 px-6 pb-10 pt-6 dark:bg-slate-900">
        {!cfg && <p className="py-8 text-center text-sm text-slate-500">{t('loading')}</p>}
        {cfg && !cfg.enabled && <p className="rounded-xl bg-amber-50 p-4 text-sm text-amber-900 ring-1 ring-amber-200">{cfg.failed ? t('errorGeneric') : t('signUpClosed')}</p>}
        {cfg?.enabled && (
          <form onSubmit={submit} noValidate className="space-y-4">
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">
              {t('fullName')}
              <input className={`${input} mt-1.5`} autoComplete="name" required minLength={2} maxLength={100} value={form.name} onChange={set('name')} />
              {fieldError('name')}
            </label>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">
              {t('email')}
              <input className={`${input} mt-1.5`} type="email" inputMode="email" autoComplete="email" required placeholder={`name${cfg.domains[0] ? `@${cfg.domains[0]}` : ''}`} value={form.email} onChange={set('email')} />
              {fieldError('email')}
            </label>
            {cfg.departments.length > 0 && (
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">
                {t('chooseDepartment')}
                <select className={`${input} mt-1.5`} value={form.department} onChange={set('department')}>
                  <option value="">—</option>
                  {cfg.departments.map((d) => (
                    <option key={d._id} value={d._id}>
                      {d.name}
                    </option>
                  ))}
                </select>
                {fieldError('department')}
              </label>
            )}
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">
              {t('password')}
              <span className="relative mt-1.5 block">
                <input className={`${input} pr-12`} type={show ? 'text' : 'password'} autoComplete="new-password" required value={form.password} onChange={set('password')} />
                <button type="button" onClick={() => setShow((v) => !v)} className="absolute inset-y-0 right-0 inline-flex w-12 items-center justify-center text-slate-500" aria-label={show ? 'Hide password' : 'Show password'}>
                  {show ? <EyeOff className="h-5 w-5" aria-hidden /> : <Eye className="h-5 w-5" aria-hidden />}
                </button>
              </span>
              <span className="mt-1 block text-xs font-normal text-slate-500 dark:text-slate-400">{t('passwordRules')}</span>
              {fieldError('password')}
            </label>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">
              {t('confirmPassword')}
              <input className={`${input} mt-1.5`} type={show ? 'text' : 'password'} autoComplete="new-password" required value={form.confirm} onChange={set('confirm')} />
              {fieldError('confirm')}
            </label>
            {formError && (
              <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-800 ring-1 ring-red-200">
                {formError}
              </p>
            )}
            <button type="submit" disabled={busy || !online || !form.name || !form.email || !form.password || !form.confirm} className={`${btnPrimary} w-full text-base`}>
              {busy && <Loader2 className="h-5 w-5 animate-spin" aria-hidden />}
              {busy ? t('creatingAccount') : t('signUp')}
            </button>
          </form>
        )}
        <Link to="/m/login" className="mt-6 block text-center text-sm font-semibold text-navy-700 dark:text-sky-400">
          {t('haveAccount')}
        </Link>
      </div>
    </div>
  );
}
