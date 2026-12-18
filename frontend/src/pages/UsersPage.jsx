import { KeyRound, Pencil, Search, Trash2, UserPlus, Users } from 'lucide-react';
import { useEffect, useState } from 'react';
import { usersApi } from '../api/endpoints.js';
import { PERM, ROLE_OPTIONS, roleLabel } from '../auth/permissions.js';
import { useAuth } from '../auth/useAuth.js';
import Dialog from '../components/ui/Dialog.jsx';
import {
  Button,
  Field,
  Notice,
  PASSWORD_HINT,
  PasswordInput,
  SelectInput,
  TextInput,
  clientPasswordProblems,
  fieldErrors,
} from '../components/ui/Form.jsx';
import { EmptyState, ErrorState, LoadingState } from '../components/ui/States.jsx';
import StatusBadge from '../components/ui/StatusBadge.jsx';
import { useApi } from '../hooks/useApi.js';
import { timeAgo } from '../utils/format.js';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function useDebounced(value, ms = 300) {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}

// ------------------------------------------------------------------ create / edit
function UserFormDialog({ open, mode, initial, isSelf, onClose, onSaved }) {
  const blank = { name: '', email: '', role: 'staff', phone: '', password: '', isActive: true, canApproveAnnouncements: false };
  const [form, setForm] = useState(blank);
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setForm(initial ? { ...blank, ...initial, phone: initial.phone || '', password: '' } : blank);
    setErrors({});
    setFormError('');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initial]);

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }));

  const submit = async () => {
    const errs = {};
    if (form.name.trim().length < 2) errs.name = 'Name must be at least 2 characters';
    if (!EMAIL_RE.test(form.email.trim())) errs.email = 'Enter a valid email address';
    if (mode === 'create') {
      const p = clientPasswordProblems(form.password);
      if (p.length) errs.password = p.join(' · ');
    }
    setErrors(errs);
    if (Object.keys(errs).length) return;

    setSaving(true);
    setFormError('');
    try {
      if (mode === 'create') {
        await usersApi.create({
          name: form.name.trim(),
          email: form.email.trim(),
          role: form.role,
          phone: form.phone.trim() || undefined,
          password: form.password,
          mustChangePassword: true,
        });
      } else {
        const body = { name: form.name.trim(), email: form.email.trim(), phone: form.phone.trim() };
        if (!isSelf) {
          body.role = form.role;
          body.isActive = form.isActive;
          if (form.role === 'super_admin') body.canApproveAnnouncements = Boolean(form.canApproveAnnouncements);
          else if (initial.canApproveAnnouncements && initial.role === 'super_admin') body.canApproveAnnouncements = false;
        }
        await usersApi.update(initial._id, body);
      }
      onSaved(mode === 'create' ? `User ${form.email.trim()} created. They must change the temporary password at first sign-in.` : 'User updated.');
    } catch (err) {
      setErrors(fieldErrors(err));
      setFormError(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog
      open={open}
      title={mode === 'create' ? 'Add user' : 'Edit user'}
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button loading={saving} onClick={submit}>{mode === 'create' ? 'Create user' : 'Save'}</Button>
        </>
      }
    >
      <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); submit(); }} noValidate>
        <Notice type="error">{formError}</Notice>
        <Field label="Full name" htmlFor="uf-name" error={errors.name}>
          <TextInput id="uf-name" value={form.name} onChange={set('name')} error={errors.name} />
        </Field>
        <Field label="Email" htmlFor="uf-email" error={errors.email}>
          <TextInput id="uf-email" type="email" autoCapitalize="none" value={form.email} onChange={set('email')} error={errors.email} />
        </Field>
        <Field label="Role" htmlFor="uf-role" error={errors.role} hint={isSelf ? 'You cannot change your own role.' : undefined}>
          <SelectInput id="uf-role" value={form.role} onChange={set('role')} disabled={isSelf} error={errors.role}>
            {ROLE_OPTIONS.map((r) => (
              <option key={r.value} value={r.value}>{r.label}</option>
            ))}
          </SelectInput>
        </Field>
        <Field label="Phone (optional)" htmlFor="uf-phone" error={errors.phone}>
          <TextInput id="uf-phone" type="tel" value={form.phone} onChange={set('phone')} error={errors.phone} />
        </Field>
        {mode === 'create' && (
          <Field label="Temporary password" htmlFor="uf-pw" error={errors.password} hint={`${PASSWORD_HINT} The user must change it at first sign-in.`}>
            <PasswordInput id="uf-pw" autoComplete="new-password" value={form.password} onChange={set('password')} error={errors.password} />
          </Field>
        )}
        {mode === 'edit' && !isSelf && form.role === 'super_admin' && (
          <label className="flex items-start gap-2 rounded-lg bg-amber-50 p-3 text-sm text-amber-900 ring-1 ring-amber-200">
            <input type="checkbox" checked={Boolean(form.canApproveAnnouncements)} onChange={set('canApproveAnnouncements')} className="mt-0.5 h-4 w-4 rounded border-slate-300" />
            <span>
              Authorise this Super Admin to approve announcements and emergency alerts.
              <span className="block text-xs text-amber-800">The Principal can always approve. Super Admins need this explicit permission, granted by another Super Admin.</span>
            </span>
          </label>
        )}
        {mode === 'edit' && !isSelf && (
          <label className="flex items-center gap-2 text-sm text-slate-700">
            <input type="checkbox" checked={form.isActive} onChange={set('isActive')} className="h-4 w-4 rounded border-slate-300" />
            Account active (unchecking signs the user out everywhere)
          </label>
        )}
        <button type="submit" hidden />
      </form>
    </Dialog>
  );
}

// ------------------------------------------------------------------ reset password
function ResetPasswordDialog({ user, onClose, onDone }) {
  const [pw, setPw] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setPw('');
    setError('');
  }, [user]);

  const submit = async () => {
    const p = clientPasswordProblems(pw);
    if (p.length) return setError(p.join(' · '));
    setSaving(true);
    try {
      await usersApi.resetPassword(user._id, pw);
      onDone(`Temporary password set for ${user.email}. Share it securely; they must change it at sign-in.`);
    } catch (err) {
      setError(fieldErrors(err).newPassword || err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog
      open={Boolean(user)}
      title="Reset password"
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button loading={saving} onClick={submit}>Set temporary password</Button>
        </>
      }
    >
      <p className="mb-3 text-sm text-slate-600">
        Set a temporary password for <strong>{user?.email}</strong>. All of their sessions will be signed out.
      </p>
      <Field label="Temporary password" htmlFor="rp-pw" error={error} hint={PASSWORD_HINT}>
        <PasswordInput id="rp-pw" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} error={error} />
      </Field>
    </Dialog>
  );
}

// ------------------------------------------------------------------ delete
function DeleteDialog({ user, onClose, onDone }) {
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  useEffect(() => setError(''), [user]);

  const submit = async () => {
    setSaving(true);
    try {
      await usersApi.remove(user._id);
      onDone(`User ${user.email} deleted.`);
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog
      open={Boolean(user)}
      title="Delete user"
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button variant="danger" loading={saving} onClick={submit}>Delete</Button>
        </>
      }
    >
      <Notice type="error">{error}</Notice>
      <p className="text-sm text-slate-600">
        Delete <strong>{user?.name}</strong> ({user?.email})? They will be signed out and cannot sign in again. Their past
        actions stay in the audit log.
      </p>
    </Dialog>
  );
}

// ------------------------------------------------------------------ page
export default function UsersPage() {
  const { user: me, can } = useAuth();
  const canManage = can(PERM.USERS_MANAGE);
  const [search, setSearch] = useState('');
  const [role, setRole] = useState('');
  const [active, setActive] = useState('');
  const [page, setPage] = useState(1);
  const [notice, setNotice] = useState('');
  const [dialog, setDialog] = useState({ type: null, user: null });
  const debounced = useDebounced(search);

  useEffect(() => setPage(1), [debounced, role, active]);

  const { data, meta, error, loading, reload } = useApi(
    (opts) => usersApi.list({ search: debounced || undefined, role: role || undefined, isActive: active || undefined, page, limit: 20 }, opts),
    [debounced, role, active, page],
  );

  const close = () => setDialog({ type: null, user: null });
  const done = (msg) => {
    close();
    setNotice(msg);
    reload();
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900 sm:text-2xl">Users</h1>
          <p className="text-sm text-slate-500">Accounts, roles and access</p>
        </div>
        {canManage && (
          <Button onClick={() => setDialog({ type: 'create', user: null })}>
            <UserPlus className="h-4 w-4" aria-hidden /> Add user
          </Button>
        )}
      </div>

      {notice && <Notice onClose={() => setNotice('')}>{notice}</Notice>}

      <div className="grid gap-2 sm:grid-cols-[1fr_auto_auto]">
        <label className="relative">
          <span className="sr-only">Search users</span>
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden />
          <TextInput type="search" placeholder="Search name or email" value={search} onChange={(e) => setSearch(e.target.value)} className="pl-9" />
        </label>
        <SelectInput aria-label="Filter by role" value={role} onChange={(e) => setRole(e.target.value)}>
          <option value="">All roles</option>
          {ROLE_OPTIONS.map((r) => (
            <option key={r.value} value={r.value}>{r.label}</option>
          ))}
        </SelectInput>
        <SelectInput aria-label="Filter by status" value={active} onChange={(e) => setActive(e.target.value)}>
          <option value="">Active and disabled</option>
          <option value="true">Active only</option>
          <option value="false">Disabled only</option>
        </SelectInput>
      </div>

      {loading && <LoadingState label="Loading users…" />}
      {error && <ErrorState error={error} onRetry={reload} />}
      {data?.length === 0 && <EmptyState title="No users found" description="Try a different search or filter." icon={Users} />}

      {data?.length > 0 && (
        <ul className="grid gap-3 lg:grid-cols-2">
          {data.map((u) => {
            const isSelf = String(u._id) === String(me._id);
            return (
              <li key={u._id} className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-200/70">
                <div className="flex items-start gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-navy-50 font-semibold text-navy-700">
                    {u.name.charAt(0).toUpperCase()}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold text-slate-900">
                      {u.name} {isSelf && <span className="text-xs font-normal text-slate-400">(you)</span>}
                    </p>
                    <p className="truncate text-sm text-slate-500">{u.email}</p>
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      <StatusBadge status="hardware" label={roleLabel(u.role)} />
                      <StatusBadge status={u.isActive ? 'online' : 'offline'} label={u.isActive ? 'Active' : 'Disabled'} />
                      {u.mustChangePassword && <StatusBadge status="demo" label="Password change pending" />}
                      {u.role === 'super_admin' && u.canApproveAnnouncements && <StatusBadge status="simulated" label="Can approve" />}
                    </div>
                    <p className="mt-1.5 text-xs text-slate-400">Last sign-in: {timeAgo(u.lastLoginAt)}</p>
                  </div>
                </div>
                {canManage && (
                  <div className="mt-3 flex flex-wrap gap-1 border-t border-slate-100 pt-3">
                    <Button variant="ghost" className="px-3 py-1.5" onClick={() => setDialog({ type: 'edit', user: u })}>
                      <Pencil className="h-4 w-4" aria-hidden /> Edit
                    </Button>
                    {!isSelf && (
                      <>
                        <Button variant="ghost" className="px-3 py-1.5" onClick={() => setDialog({ type: 'reset', user: u })}>
                          <KeyRound className="h-4 w-4" aria-hidden /> Reset password
                        </Button>
                        <Button variant="ghost" className="px-3 py-1.5 text-red-600 hover:bg-red-50" onClick={() => setDialog({ type: 'delete', user: u })}>
                          <Trash2 className="h-4 w-4" aria-hidden /> Delete
                        </Button>
                      </>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {meta && meta.totalPages > 1 && (
        <nav className="flex items-center justify-center gap-3 text-sm" aria-label="Pagination">
          <Button variant="secondary" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>Previous</Button>
          <span className="text-slate-500">Page {meta.page} of {meta.totalPages}</span>
          <Button variant="secondary" disabled={page >= meta.totalPages} onClick={() => setPage((p) => p + 1)}>Next</Button>
        </nav>
      )}

      <UserFormDialog
        open={dialog.type === 'create' || dialog.type === 'edit'}
        mode={dialog.type === 'edit' ? 'edit' : 'create'}
        initial={dialog.type === 'edit' ? dialog.user : null}
        isSelf={dialog.user && String(dialog.user._id) === String(me._id)}
        onClose={close}
        onSaved={done}
      />
      <ResetPasswordDialog user={dialog.type === 'reset' ? dialog.user : null} onClose={close} onDone={done} />
      <DeleteDialog user={dialog.type === 'delete' ? dialog.user : null} onClose={close} onDone={done} />
    </div>
  );
}
