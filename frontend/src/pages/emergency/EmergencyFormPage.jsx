import { ArrowLeft, Info, Siren } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { emergencyApi, screensApi } from '../../api/endpoints.js';
import { PERM } from '../../auth/permissions.js';
import { useAuth } from '../../auth/useAuth.js';
import { AlertPreview } from '../../components/emergency/AlertBits.jsx';
import { Card } from '../../components/ui/Card.jsx';
import { Button, Field, Notice, TextInput, fieldErrors } from '../../components/ui/Form.jsx';
import { ErrorState, LoadingState } from '../../components/ui/States.jsx';
import { useToast } from '../../components/ui/ToastContext.js';
import { useApi } from '../../hooks/useApi.js';
import { SEVERITY, SEVERITY_ORDER } from '../../schedules/scheduleMeta.js';
import { collegeInputFromNow, isBefore } from '../../utils/datetime.js';

/**
 * EMERGENCY ALERT CREATION  —  /emergency/new   (Principal, Super Admin)
 * Title, message, severity, target screens, start (now or later) and expiry. It then needs
 * authorisation by an approver. A CRITICAL alert may be authorised and published in one step by
 * its creator if they are an approver (EMERGENCY_SELF_APPROVAL=critical, the default).
 */
const QUICK = [
  { label: '30 min', hours: 0.5 },
  { label: '1 hour', hours: 1 },
  { label: '2 hours', hours: 2 },
  { label: '4 hours', hours: 4 },
  { label: '1 day', hours: 24 },
];

export default function EmergencyFormPage() {
  const { can } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();
  const screens = useApi((opts) => screensApi.list({ limit: 100, assignable: 'true' }, opts), []);
  const [form, setForm] = useState({ title: '', message: '', severity: 'high', targetScreens: [], startNow: true, startAt: collegeInputFromNow(0.25), endAt: collegeInputFromNow(1), oneStep: false });
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState(false);
  const canAuthorize = can(PERM.EMERGENCY_AUTHORIZE) && can(PERM.EMERGENCY_PUBLISH);
  const oneStepAllowed = canAuthorize && form.severity === 'critical';
  const preview = useMemo(() => {
    const first = (screens.data || []).find((s) => form.targetScreens.includes(s._id));
    return first?.dimensions || { widthPx: 384, heightPx: 128 };
  }, [screens.data, form.targetScreens]);

  const set = (patch) => {
    setForm((f) => ({ ...f, ...patch }));
    setErrors((er) => ({ ...er, ...Object.fromEntries(Object.keys(patch).map((k) => [k, undefined])) }));
  };
  const err = (k) => errors[k];
  const allIds = (screens.data || []).map((s) => s._id);

  const submit = async (e) => {
    e.preventDefault();
    setFormError('');
    const ex = {};
    if (form.title.trim().length < 3) ex.title = 'At least 3 characters';
    if (form.message.trim().length < 3) ex.message = 'At least 3 characters';
    if (!form.targetScreens.length) ex.targetScreens = 'Choose at least one screen';
    if (!form.startNow && !isBefore(form.startAt, form.endAt)) ex.endAt = 'Expiry must be after the start';
    setErrors(ex);
    if (Object.keys(ex).length) return setFormError('Please correct the highlighted fields.');
    setBusy(true);
    try {
      const { data } = await emergencyApi.create({
        title: form.title.trim(),
        message: form.message.trim(),
        severity: form.severity,
        targetScreens: form.targetScreens,
        ...(form.startNow ? {} : { startAt: form.startAt }),
        endAt: form.endAt,
        approveAndPublish: oneStepAllowed && form.oneStep,
      });
      toast.success(data.status === 'active' ? 'Emergency alert is LIVE on the selected screens.' : 'Alert created. Approvers have been notified.');
      navigate(`/emergency/${data._id}`, { replace: true });
    } catch (ex2) {
      setErrors(fieldErrors(ex2));
      setFormError(ex2.message);
    } finally {
      setBusy(false);
    }
  };

  if (screens.loading) return <LoadingState />;
  if (screens.error) return <ErrorState error={screens.error} onRetry={screens.reload} />;

  return (
    <div className="space-y-4 pb-20 md:pb-0">
      <Link to="/emergency" className="inline-flex items-center gap-1 text-sm font-medium text-navy-700 hover:underline">
        <ArrowLeft className="h-4 w-4" aria-hidden /> Emergency alerts
      </Link>
      <h1 className="flex items-center gap-2 text-xl font-bold text-slate-900 sm:text-2xl"><Siren className="h-6 w-6 text-red-600" aria-hidden />New emergency alert</h1>
      <Notice type="error" onClose={formError ? () => setFormError('') : undefined}>{formError}</Notice>

      <form onSubmit={submit} noValidate className="grid gap-4 lg:grid-cols-5">
        <div className="space-y-4 lg:col-span-3">
          <Card title="Severity">
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4" role="radiogroup" aria-label="Severity">
              {SEVERITY_ORDER.map((sv) => {
                const m = SEVERITY[sv];
                const on = form.severity === sv;
                return (
                  <button key={sv} type="button" role="radio" aria-checked={on} onClick={() => set({ severity: sv })} className={`rounded-xl border-2 p-3 text-left ${on ? m.border : 'border-transparent ring-1 ring-slate-200'}`}>
                    <span className={`inline-block rounded px-1.5 py-0.5 text-xs font-bold uppercase ${m.cls}`}>{m.label}</span>
                    <span className="mt-1 block text-xs text-slate-600">{m.hint}</span>
                  </button>
                );
              })}
            </div>
          </Card>

          <Card title="Message">
            <div className="space-y-3">
              <Field label="Alert title" error={err('title')}>
                <TextInput value={form.title} onChange={(e) => set({ title: e.target.value })} maxLength={120} placeholder="e.g. Fire alarm — Block B" error={err('title')} />
              </Field>
              <Field label="Emergency message (shown on the screens)" error={err('message')} hint={`${form.message.length}/500`}>
                <textarea rows={3} maxLength={500} value={form.message} onChange={(e) => set({ message: e.target.value })} className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-base outline-none focus:border-navy-500 focus:ring-2 focus:ring-navy-100 sm:text-sm" placeholder="Short, clear instruction, e.g. Leave the building by the nearest exit." />
              </Field>
            </div>
          </Card>

          <Card title="Screens">
            <div className="mb-2 flex gap-3 text-sm">
              <button type="button" className="font-medium text-navy-700" onClick={() => set({ targetScreens: allIds })}>Select all</button>
              <button type="button" className="text-slate-500" onClick={() => set({ targetScreens: [] })}>Clear</button>
            </div>
            <ul className="grid gap-2 sm:grid-cols-2">
              {(screens.data || []).map((s) => (
                <li key={s._id}>
                  <label className="flex cursor-pointer items-center gap-2 rounded-lg px-3 py-2.5 text-sm ring-1 ring-slate-200 has-[:checked]:bg-red-50 has-[:checked]:ring-red-300">
                    <input type="checkbox" checked={form.targetScreens.includes(s._id)} onChange={() => set({ targetScreens: form.targetScreens.includes(s._id) ? form.targetScreens.filter((x) => x !== s._id) : [...form.targetScreens, s._id] })} />
                    <span className="min-w-0 flex-1 truncate">{s.name}</span>
                    {s.displayStatus !== 'active' && <span className="text-[11px] text-amber-700">{s.displayStatus}</span>}
                  </label>
                </li>
              ))}
            </ul>
            {err('targetScreens') && <p className="mt-2 text-xs font-medium text-red-600">{err('targetScreens')}</p>}
          </Card>

          <Card title="When (college time)">
            <div className="space-y-3">
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={form.startNow} onChange={(e) => set({ startNow: e.target.checked })} /> Start as soon as it is published
              </label>
              {!form.startNow && (
                <Field label="Start" error={err('startAt')}>
                  <TextInput type="datetime-local" value={form.startAt} onChange={(e) => set({ startAt: e.target.value })} />
                </Field>
              )}
              <Field label="Expires" error={err('endAt')}>
                <TextInput type="datetime-local" value={form.endAt} onChange={(e) => set({ endAt: e.target.value })} error={err('endAt')} />
              </Field>
              <div className="flex flex-wrap gap-1.5">
                {QUICK.map((q) => (
                  <button key={q.label} type="button" onClick={() => set({ endAt: collegeInputFromNow(q.hours) })} className="rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-700 hover:bg-slate-200">
                    +{q.label}
                  </button>
                ))}
              </div>
            </div>
          </Card>
        </div>

        <div className="space-y-4 lg:col-span-2">
          <Card title="Preview">
            <AlertPreview title={form.title} message={form.message} severity={form.severity} dimensions={preview} />
          </Card>
          <Card title="Authorisation">
            <p className="flex items-start gap-2 text-sm text-slate-600">
              <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
              Every alert must be authorised by the Principal (or an authorised Super Admin) before it reaches any screen. Approvers are notified immediately.
            </p>
            {canAuthorize && (
              <label className={`mt-3 flex items-start gap-2 rounded-lg p-3 text-sm ring-1 ${oneStepAllowed ? 'bg-red-50 ring-red-200' : 'bg-slate-50 text-slate-400 ring-slate-200'}`}>
                <input type="checkbox" className="mt-0.5" disabled={!oneStepAllowed} checked={oneStepAllowed && form.oneStep} onChange={(e) => set({ oneStep: e.target.checked })} />
                <span>
                  <span className="font-semibold">Authorise and publish now</span>
                  <span className="block text-xs">{oneStepAllowed ? 'Allowed for CRITICAL alerts you create. This is recorded in the audit log.' : 'Only for CRITICAL alerts — other severities need a second approver.'}</span>
                </span>
              </label>
            )}
          </Card>
          <Button type="submit" loading={busy} className="w-full !bg-red-600 hover:!bg-red-700">
            <Siren className="h-4 w-4" aria-hidden /> {oneStepAllowed && form.oneStep ? 'Authorise and publish now' : 'Create alert'}
          </Button>
        </div>
      </form>
    </div>
  );
}
