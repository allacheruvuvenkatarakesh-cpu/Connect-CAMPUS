import { LogIn, MonitorPlay } from 'lucide-react';
import { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/useAuth.js';
import { Button, Field, Notice, PasswordInput, TextInput, fieldErrors } from '../components/ui/Form.jsx';
import { LoadingState } from '../components/ui/States.jsx';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const MESSAGES = {
  INVALID_CREDENTIALS: 'Invalid email or password.',
  ACCOUNT_LOCKED: null, // use server message (includes minutes)
  ACCOUNT_DISABLED: null,
  RATE_LIMITED: null,
  NETWORK_ERROR: 'Cannot reach the server. Check your connection and that the backend is running.',
  SERVICE_UNAVAILABLE: 'The system is temporarily unavailable (database offline). Please try again shortly.',
};

export default function LoginPage() {
  const { status, login, sessionMessage } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  if (status === 'loading') return <LoadingState label="Checking your session…" />;
  if (status === 'authenticated') return <Navigate to={location.state?.from?.pathname || '/'} replace />;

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
      const to = user.mustChangePassword ? '/profile' : location.state?.from?.pathname || '/';
      navigate(to, { replace: true });
    } catch (err) {
      setErrors(fieldErrors(err));
      setFormError(MESSAGES[err.code] ?? err.message);
      setPassword('');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-full items-center justify-center bg-navy-900 px-4 py-10">
      <div className="w-full max-w-sm">
        <div className="mb-6 text-center text-white">
          <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-white/10">
            <MonitorPlay className="h-7 w-7 text-amber-300" aria-hidden />
          </div>
          <h1 className="text-2xl font-bold">Campus LED</h1>
          <p className="mt-1 text-sm text-navy-200">One Mobile. Every Campus Screen. Instant Communication.</p>
        </div>

        <form onSubmit={onSubmit} noValidate className="space-y-4 rounded-2xl bg-white p-6 shadow-xl">
          <h2 className="text-lg font-semibold text-slate-900">Sign in</h2>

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
            <PasswordInput
              id="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              error={errors.password}
            />
          </Field>

          <Button type="submit" loading={submitting} className="w-full">
            {!submitting && <LogIn className="h-4 w-4" aria-hidden />} Sign in
          </Button>

          <p className="text-center text-xs text-slate-500">
            Staff accounts are created by the system administrator. Forgot your password? Ask your administrator to reset it.
          </p>
          <p className="text-center text-sm">
            <Link to="/m/signup" className="font-semibold text-navy-700 hover:underline">Student? Create an account with your college email</Link>
          </p>
        </form>
      </div>
    </div>
  );
}
