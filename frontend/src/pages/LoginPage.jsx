import { LogIn, MonitorPlay, UserPlus } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { authApi } from '../api/endpoints.js';
import { useAuth } from '../auth/useAuth.js';
import { Button, Field, Notice, PasswordInput, SelectInput, TextInput, fieldErrors } from '../components/ui/Form.jsx';
import { LoadingState } from '../components/ui/States.jsx';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const MESSAGES = {
  INVALID_CREDENTIALS: 'Invalid email or password.',
  ACCOUNT_LOCKED: null, // use server message (includes minutes)
  ACCOUNT_DISABLED: null,
  RATE_LIMITED: null,
  NETWORK_ERROR: 'Cannot reach the server. Check your connection; the server may take up to a minute to wake up.',
  SERVICE_UNAVAILABLE: 'The system is temporarily unavailable (database offline). Please try again shortly.',
};

/** Where a signed-in user goes: back to the page they asked for, else the app home (which sends students to /m). */
function nextPath(location, user) {
  if (user?.mustChangePassword) return '/profile';
  const from = location.state?.from;
  const path = from ? `${from.pathname || ''}${from.search || ''}` : '';
  return path && path !== '/login' && path !== '/signup' ? path : '/';
}

/**
 * One screen for everyone: "Sign in" for every role (Super Admin, Principal, HOD, Staff,
 * LED Operator, Viewer, Student) and "Create account" for students with a college email.
 * The server decides roles and checks every rule; this form only helps.
 */
export default function LoginPage({ initialMode = 'signin' }) {
  const { status, login, applySession, sessionMessage } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [mode, setMode] = useState(initialMode === 'signup' ? 'signup' : 'signin');

  useEffect(() => setMode(initialMode === 'signup' ? 'signup' : 'signin'), [initialMode]);

  if (status === 'loading') return <LoadingState label="Checking your session…" />;
  if (status === 'authenticated') return <Navigate to={nextPath(location, null)} replace />;

  const switchTo = (next) => {
    setMode(next);
    // Keep the address in step so the tab can be linked to and the back button works as expected.
    navigate(next === 'signup' ? '/signup' : '/login', { replace: true, state: location.state });
  };

  const tab = (key, label, Icon) => (
    <button
      type="button"
      role="tab"
      id={`tab-${key}`}
      aria-selected={mode === key}
      aria-controls={`panel-${key}`}
      onClick={() => switchTo(key)}
      className={`flex flex-1 items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-sm font-semibold transition ${
        mode === key ? 'bg-white text-navy-900 shadow' : 'text-slate-600 hover:text-slate-900'
      }`}
    >
      <Icon className="h-4 w-4" aria-hidden /> {label}
    </button>
  );

  return (
    <div className="flex min-h-full items-center justify-center bg-navy-900 px-4 py-10">
      <div className="w-full max-w-md">
        <div className="mb-6 text-center text-white">
          <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-white/10">
            <MonitorPlay className="h-7 w-7 text-amber-300" aria-hidden />
          </div>
          <h1 className="text-2xl font-bold">CampusConnect</h1>
          <p className="mt-1 text-sm text-navy-200">One Mobile. Every Campus Screen. Instant Communication.</p>
        </div>

        <div className="rounded-2xl bg-white p-6 shadow-xl">
          <div role="tablist" aria-label="Sign in or create an account" className="mb-5 flex gap-1 rounded-2xl bg-slate-100 p-1">
            {tab('signin', 'Sign in', LogIn)}
            {tab('signup', 'Create account', UserPlus)}
          </div>

          {mode === 'signin' ? (
            <SignInForm
              login={login}
              sessionMessage={sessionMessage}
              onDone={(user) => navigate(nextPath(location, user), { replace: true })}
              onSwitch={() => switchTo('signup')}
            />
          ) : (
            <SignUpForm
              applySession={applySession}
              onDone={() => navigate('/m', { replace: true })}
              onSwitch={() => switchTo('signin')}
            />
          )}
        </div>
      </div>
    </div>
  );
}

function SignInForm({ login, sessionMessage, onDone, onSwitch }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const validate = () => {
    const e = {};
    if (!email.trim()) e.email = 'Email is required';
    else if (!EMAIL_RE.test(email.trim())) e.email = 'Enter a valid email address';
    if (!password) e.password = 'Password is required';
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const onSubmit = async (ev) => {
    ev.preventDefault();
    setFormError('');
    if (!validate()) return;
    setSubmitting(true);
    try {
      const user = await login(email.trim(), password);
      onDone(user);
    } catch (err) {
      setErrors(fieldErrors(err));
      setFormError(MESSAGES[err.code] ?? err.message);
      setPassword('');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form id="panel-signin" role="tabpanel" aria-labelledby="tab-signin" onSubmit={onSubmit} noValidate className="space-y-4">
      <p className="text-sm text-slate-600">For administrators, principals, HODs, staff, LED operators and students.</p>

      {sessionMessage && !formError && <Notice type="success">{sessionMessage}</Notice>}
      <Notice type="error">{formError}</Notice>

      <Field label="Email" htmlFor="email" error={errors.email}>
        <TextInput
          id="email"
          type="email"
          inputMode="email"
          autoComplete="username"
          autoCapitalize="none"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          error={errors.email}
          placeholder="you@college.edu"
        />
      </Field>

      <Field label="Password" htmlFor="password" error={errors.password}>
        <PasswordInput id="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} error={errors.password} />
      </Field>

      <Button type="submit" loading={submitting} className="w-full">
        {!submitting && <LogIn className="h-4 w-4" aria-hidden />} Sign in
      </Button>

      <p className="text-center text-xs text-slate-500">
        Staff and admin accounts are created by the Super Admin. Forgot your password? Ask your administrator to reset it.
      </p>
      <p className="text-center text-sm">
        New student?{' '}
        <button type="button" onClick={onSwitch} className="font-semibold text-navy-700 hover:underline">
          Create an account
        </button>
      </p>
    </form>
  );
}

function SignUpForm({ applySession, onDone, onSwitch }) {
  const [cfg, setCfg] = useState(null);
  const [form, setForm] = useState({ name: '', email: '', password: '', confirm: '', department: '' });
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    let live = true;
    authApi
      .signupConfig()
      .then(({ data }) => live && setCfg(data))
      .catch(() => live && setCfg({ enabled: false, domains: [], departments: [], failed: true }));
    return () => {
      live = false;
    };
  }, []);

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const domains = cfg?.domains || [];

  const validate = () => {
    const e = {};
    if (form.name.trim().length < 2) e.name = 'Enter your full name';
    const email = form.email.trim().toLowerCase();
    if (!EMAIL_RE.test(email)) e.email = 'Enter a valid email address';
    else if (domains.length && !domains.some((d) => email.endsWith(`@${d.toLowerCase()}`))) e.email = `Use your college email (${domains.map((d) => `@${d}`).join(', ')})`;
    if
