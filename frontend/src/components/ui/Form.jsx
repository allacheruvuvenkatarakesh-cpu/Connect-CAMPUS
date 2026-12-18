import { CheckCircle2, Eye, EyeOff, XCircle } from 'lucide-react';
import { useState } from 'react';

export const inputCls =
  'w-full rounded-lg border bg-white px-3 py-2.5 text-sm outline-none transition focus:ring-2 disabled:bg-slate-50 disabled:text-slate-500';

const borderCls = (error) =>
  error ? 'border-red-300 focus:border-red-500 focus:ring-red-100' : 'border-slate-200 focus:border-navy-500 focus:ring-navy-100';

export function Field({ label, error, hint, children, htmlFor }) {
  return (
    <div className="grid gap-1">
      {label && (
        <label htmlFor={htmlFor} className="text-sm font-medium text-slate-700">
          {label}
        </label>
      )}
      {children}
      {error ? (
        <p className="text-xs font-medium text-red-600" role="alert">
          {error}
        </p>
      ) : hint ? (
        <p className="text-xs text-slate-500">{hint}</p>
      ) : null}
    </div>
  );
}

export function TextInput({ error, className = '', ...props }) {
  return <input {...props} aria-invalid={Boolean(error)} className={`${inputCls} ${borderCls(error)} ${className}`} />;
}

export function SelectInput({ error, className = '', children, ...props }) {
  return (
    <select {...props} aria-invalid={Boolean(error)} className={`${inputCls} ${borderCls(error)} ${className}`}>
      {children}
    </select>
  );
}

export function PasswordInput({ error, ...props }) {
  const [show, setShow] = useState(false);
  return (
    <div className="relative">
      <input
        {...props}
        type={show ? 'text' : 'password'}
        aria-invalid={Boolean(error)}
        className={`${inputCls} ${borderCls(error)} pr-10`}
      />
      <button
        type="button"
        onClick={() => setShow((s) => !s)}
        className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-slate-400 hover:text-slate-600"
        aria-label={show ? 'Hide password' : 'Show password'}
      >
        {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
      </button>
    </div>
  );
}

/** Success / error banner for form results. */
export function Notice({ type = 'success', children, onClose }) {
  if (!children) return null;
  const ok = type === 'success';
  const Icon = ok ? CheckCircle2 : XCircle;
  return (
    <div
      role={ok ? 'status' : 'alert'}
      className={`flex items-start gap-2 rounded-lg px-3 py-2.5 text-sm ring-1 ${
        ok ? 'bg-emerald-50 text-emerald-800 ring-emerald-200' : 'bg-red-50 text-red-800 ring-red-200'
      }`}
    >
      <Icon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
      <div className="flex-1">{children}</div>
      {onClose && (
        <button type="button" onClick={onClose} className="text-xs font-medium opacity-70 hover:opacity-100">
          Dismiss
        </button>
      )}
    </div>
  );
}

export function Button({ variant = 'primary', loading = false, children, className = '', ...props }) {
  const styles = {
    primary: 'bg-navy-900 text-white hover:bg-navy-800',
    secondary: 'bg-white text-slate-700 ring-1 ring-slate-200 hover:bg-slate-50',
    danger: 'bg-red-600 text-white hover:bg-red-700',
    success: 'bg-emerald-600 text-white hover:bg-emerald-700',
    ghost: 'text-navy-700 hover:bg-navy-50',
  };
  return (
    <button
      {...props}
      disabled={loading || props.disabled}
      className={`inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-sm font-medium transition disabled:cursor-not-allowed disabled:opacity-60 ${styles[variant]} ${className}`}
    >
      {loading && <span className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" aria-hidden />}
      {children}
    </button>
  );
}

/** Map API validation details [{field, message}] to { field: message }. */
export function fieldErrors(apiError) {
  const out = {};
  for (const d of apiError?.details || []) {
    if (d.field && !out[d.field]) out[d.field] = d.message;
  }
  return out;
}

export const PASSWORD_HINT = 'At least 10 characters with letters and numbers. Avoid your name or email.';

/** Client-side mirror of the server password policy (server is authoritative). */
export function clientPasswordProblems(pw) {
  const problems = [];
  if (pw.length < 10) problems.push('Use at least 10 characters');
  if (!/[A-Za-z]/.test(pw)) problems.push('Include a letter');
  if (!/\d/.test(pw)) problems.push('Include a number');
  if (new TextEncoder().encode(pw).length > 72) problems.push('Too long');
  return problems;
}
