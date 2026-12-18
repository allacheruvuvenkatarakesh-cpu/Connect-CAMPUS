import { KeyRound, LogOut, MonitorSmartphone, ShieldCheck, Users } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { authApi } from '../api/endpoints.js';
import { PERM, roleLabel } from '../auth/permissions.js';
import { useAuth } from '../auth/useAuth.js';
import { Card } from '../components/ui/Card.jsx';
import {
  Button,
  Field,
  Notice,
  PASSWORD_HINT,
  PasswordInput,
  TextInput,
  clientPasswordProblems,
  fieldErrors,
} from '../components/ui/Form.jsx';
import StatusBadge from '../components/ui/StatusBadge.jsx';
import { formatDateTime, humanize } from '../utils/format.js';

function ProfileForm() {
  const { user, setUser } = useAuth();
  const [name, setName] = useState(user.name);
  const [phone, setPhone] = useState(user.phone || '');
  const [errors, setErrors] = useState({});
  const [notice, setNotice] = useState(null);
  const [saving, setSaving] = useState(false);

  const dirty = name !== user.name || phone !== (user.phone || '');

  const onSubmit = async (e) => {
    e.preventDefault();
    setNotice(null);
    const errs = {};
    if (name.trim().length < 2) errs.name = 'Name must be at least 2 characters';
    if (phone && !/^[+\d][\d\s-]*$/.test(phone.trim())) errs.phone = 'Digits, spaces, "-" and a leading "+" only';
    setErrors(errs);
    if (Object.keys(errs).length) return;

    setSaving(true);
    try {
      const { data } = await authApi.updateProfile({ name: name.trim(), phone: phone.trim() });
      setUser(data);
      setNotice({ type: 'success', text: 'Profile updated.' });
    } catch (err) {
      setErrors(fieldErrors(err));
      setNotice({ type: 'error', text: err.message });
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={onSubmit} className="space-y-3" noValidate>
      {notice && <Notice type={notice.type} onClose={() => setNotice(null)}>{notice.text}</Notice>}
      <Field label="Full name" htmlFor="pf-name" error={errors.name}>
        <TextInput id="pf-name" value={name} onChange={(e) => setName(e.target.value)} error={errors.name} autoComplete="name" />
      </Field>
      <Field label="Phone" htmlFor="pf-phone" error={errors.phone}>
        <TextInput id="pf-phone" type="tel" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} error={errors.phone} autoComplete="tel" />
      </Field>
      <Field label="Email" hint="Only the administrator can change your email or role.">
        <TextInput value={user.email} disabled />
      </Field>
      <Button type="submit" loading={saving} disabled={!dirty}>
        Save changes
      </Button>
    </form>
  );
}

function ChangePasswordForm({ forced }) {
  const { applySession } = useAuth();
  const [form, setForm] = useState({ currentPassword: '', newPassword: '', confirm: '' });
  const [errors, setErrors] = useState({});
  const [notice, setNotice] = useState(null);
  const [saving, setSaving] = useState(false);

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const onSubmit = async (e) => {
    e.preventDefault();
    setNotice(null);
    const errs = {};
    if (!form.currentPassword) errs.currentPassword = 'Enter your current password';
    const problems = clientPasswordProblems(form.newPassword);
    if (problems.length) errs.newPassword = problems.join(' · ');
    else if (form.newPassword === form.currentPassword) errs.newPassword = 'Choose a different password';
    if (form.confirm !== form.newPassword) errs.confirm = 'Passwords do not match';
    setErrors(errs);
    if (Object.keys(errs).length) return;

    setSaving(true);
    try {
      const { data } = await authApi.changePassword(form.currentPassword, form.newPassword);
      applySession(data); // new tokens; other devices are signed out
      setForm({ currentPassword: '', newPassword: '', confirm: '' });
      setNotice({ type: 'success', text: 'Password changed. You have been signed out on your other devices.' });
    } catch (err) {
      setErrors(fieldErrors(err));
      setNotice({ type: 'error', text: err.message });
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={onSubmit} className="space-y-3" noValidate>
      {forced && (
        <Notice type="error">Your administrator set a temporary password. Choose your own password to continue.</Notice>
      )}
      {notice && <Notice type={notice.type} onClose={() => setNotice(null)}>{notice.text}</Notice>}
      <Field label="Current password" htmlFor="cp-current" error={errors.currentPassword}>
        <PasswordInput id="cp-current" autoComplete="current-password" value={form.currentPassword} onChange={set('currentPassword')} error={errors.currentPassword} />
      </Field>
      <Field label="New password" htmlFor="cp-new" error={errors.newPassword} hint={PASSWORD_HINT}>
        <PasswordInput id="cp-new" autoComplete="new-password" value={form.newPassword} onChange={set('newPassword')} error={errors.newPassword} />
      </Field>
      <Field label="Confirm new password" htmlFor="cp-confirm" error={errors.confirm}>
        <PasswordInput id="cp-confirm" autoComplete="new-password" value={form.confirm} onChange={set('confirm')} error={errors.confirm} />
      </Field>
      <Button type="submit" loading={saving}>
        <KeyRound className="h-4 w-4" aria-hidden /> Change password
      </Button>
    </form>
  );
}

export default function ProfilePage() {
  const { user, logout, logoutAll, can } = useAuth();
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');

  const run = (kind, fn) => async () => {
    setBusy(kind);
    setError('');
    try {
      await fn();
    } catch (err) {
      setError(err.message || 'Something went wrong');
      setBusy('');
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold text-slate-900 sm:text-2xl">My profile</h1>
        <p className="text-sm text-slate-500">Your account, password and sessions</p>
      </div>

      <Card>
        <div className="flex flex-wrap items-center gap-4">
          <div className="flex h-14 w-14 items-center justify-center rounded-full bg-navy-900 text-xl font-bold text-white">
            {user.name?.charAt(0).toUpperCase()}
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-lg font-semibold text-slate-900">{user.name}</p>
            <p className="truncate text-sm text-slate-500">{user.email}</p>
            <div className="mt-1 flex flex-wrap gap-1.5">
              <StatusBadge status="hardware" label={roleLabel(user.role)} />
              {user.department?.code && <StatusBadge status="unknown" label={user.department.code} />}
            </div>
          </div>
        </div>
        <p className="mt-3 text-xs text-slate-500">Last sign-in: {formatDateTime(user.lastLoginAt)}</p>
      </Card>

      {user.mustChangePassword ? (
        <Card title="Change your password">
          <ChangePasswordForm forced />
        </Card>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card title="Account details">
            <ProfileForm />
          </Card>
          <Card title="Change password">
            <ChangePasswordForm />
          </Card>
        </div>
      )}

      <Card title="What your role can do" action={<ShieldCheck className="h-4 w-4 text-slate-400" aria-hidden />}>
        <ul className="flex flex-wrap gap-1.5">
          {user.permissions?.map((p) => (
            <li key={p} className="rounded-full bg-slate-100 px-2.5 py-1 text-xs text-slate-700">
              {humanize(p.replace(':', ' · '))}
            </li>
          ))}
        </ul>
      </Card>

      {can(PERM.USERS_READ) && (
        <Link
          to="/users"
          className="flex items-center gap-3 rounded-2xl bg-white p-4 text-sm font-medium text-navy-700 shadow-sm ring-1 ring-slate-200/70 hover:ring-navy-200 md:hidden"
        >
          <Users className="h-5 w-5" aria-hidden /> Manage users
        </Link>
      )}

      <Card title="Sessions">
        {error && <Notice type="error">{error}</Notice>}
        <div className="mt-2 flex flex-col gap-2 sm:flex-row">
          <Button variant="secondary" loading={busy === 'logout'} onClick={run('logout', logout)}>
            <LogOut className="h-4 w-4" aria-hidden /> Sign out
          </Button>
          <Button variant="danger" loading={busy === 'all'} onClick={run('all', logoutAll)}>
            <MonitorSmartphone className="h-4 w-4" aria-hidden /> Sign out of all devices
          </Button>
        </div>
      </Card>
    </div>
  );
}
