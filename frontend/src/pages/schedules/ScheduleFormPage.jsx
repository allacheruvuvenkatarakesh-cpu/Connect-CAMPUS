import { AlertTriangle, ArrowLeft, CalendarCheck, Info, Save, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { announcementsApi, schedulesApi } from '../../api/endpoints.js';
import { Card } from '../../components/ui/Card.jsx';
import { Button, Field, Notice, SelectInput, TextInput, fieldErrors } from '../../components/ui/Form.jsx';
import { ErrorState, LoadingState } from '../../components/ui/States.jsx';
import { useToast } from '../../components/ui/ToastContext.js';
import { useApi } from '../../hooks/useApi.js';
import { CONFLICT_OPTIONS, RECURRENCE_OPTIONS, WEEKDAYS, addDays, timeOf, todayYmd, weekdayOf } from '../../schedules/scheduleMeta.js';
import { formatWindow } from '../../utils/datetime.js';
import { formatDateTime } from '../../utils/format.js';

/**
 * SCHEDULE CREATION / EDIT  —  /schedules/new[?announcement=id]  and  /schedules/:id/edit
 * Pick an APPROVED announcement, screens among those the Principal approved, dates and times
 * (college time) and how it repeats. Conflicts are checked live (and again by the server).
 * Times must stay inside the announcement's approved display window.
 */
const EMPTY = {
  announcementId: '',
  screenIds: [],
  startDate: addDays(todayYmd(), 1),
  endDate: addDays(todayYmd(), 1),
  startTime: '09:00',
  endTime: '10:00',
  recurrence: { type: 'none', daysOfWeek: [], interval: 1, unit: 'day', exceptDates: [] },
  priority: 50,
  conflictPolicy: 'exclusive',
  notes: '',
};

function fromSchedule(s) {
  return {
    announcementId: s.announcement._id,
    screenIds: s.screens.map((x) => x._id),
    startDate: s.startDate,
    endDate: s.endDate,
    startTime: s.startTime,
    endTime: s.endTime,
    recurrence: { ...EMPTY.recurrence, ...s.recurrence },
    priority: s.priority,
    conflictPolicy: s.conflictPolicy,
    notes: s.notes || '',
  };
}

function toBody(f, { includeAnnouncement }) {
  const rec = { type: f.recurrence.type };
  if (f.recurrence.type === 'weekly' || (f.recurrence.type === 'custom' && f.recurrence.unit === 'week')) rec.daysOfWeek = f.recurrence.daysOfWeek;
  if (f.recurrence.type === 'custom') {
    rec.interval = Number(f.recurrence.interval);
    rec.unit = f.recurrence.unit;
  }
  if (f.recurrence.type !== 'none') rec.exceptDates = f.recurrence.exceptDates;
  return {
    ...(includeAnnouncement ? { announcementId: f.announcementId } : {}),
    screenIds: f.screenIds,
    startDate: f.startDate,
    endDate: f.recurrence.type === 'none' ? f.endDate : f.endDate,
    startTime: f.startTime,
    endTime: f.endTime,
    recurrence: rec,
    priority: Number(f.priority),
    conflictPolicy: f.conflictPolicy,
    notes: f.notes,
  };
}

function clientProblems(f) {
  const e = {};
  if (!f.announcementId) e.announcementId = 'Choose an approved announcement';
  if (!f.screenIds.length) e.screenIds = 'Choose at least one screen';
  if (!f.startDate) e.startDate = 'Required';
  if (!f.endDate) e.endDate = 'Required';
  if (f.endDate < f.startDate) e.endDate = 'End date must be on or after the start date';
  if (f.recurrence.type === 'none' && f.startDate === f.endDate && f.endTime <= f.startTime) e.endTime = 'End time must be after the start time';
  if (f.recurrence.type !== 'none' && f.endTime === f.startTime) e.endTime = 'Start and end cannot be the same';
  if (f.recurrence.type === 'weekly' && !f.recurrence.daysOfWeek.length) e.daysOfWeek = 'Pick at least one weekday';
  const n = Number(f.recurrence.interval);
  if (f.recurrence.type === 'custom' && (!Number.isInteger(n) || n < 1 || n > 52)) e.interval = '1–52';
  const p = Number(f.priority);
  if (!Number.isInteger(p) || p < 1 || p > 100) e.priority = '1–100';
  return e;
}

export default function ScheduleFormPage() {
  const { id } = useParams();
  const isEdit = Boolean(id);
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const toast = useToast();
  const anns = useApi((opts) => announcementsApi.list({ status: 'approved,scheduled,published', limit: 50, sort: 'start_asc' }, opts), []);
  const existing = useApi((opts) => (isEdit ? schedulesApi.get(id, opts) : Promise.resolve({ data: null })), [id]);
  const [form, setForm] = useState(null);
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState(null);
  const [skipDate, setSkipDate] = useState('');

  useEffect(() => {
    if (form) return;
    if (isEdit && existing.data) setForm(fromSchedule(existing.data));
    if (!isEdit) setForm({ ...EMPTY, announcementId: params.get('announcement') || '' });
  }, [isEdit, existing.data, form, params]);

  const selectedAnn = useMemo(() => (anns.data || []).find((a) => a._id === form?.announcementId) || (isEdit && existing.data ? { ...existing.data.announcement, targetScreens: existing.data.screens } : null), [anns.data, form?.announcementId, isEdit, existing.data]);
  const targets = selectedAnn?.targetScreens || [];

  // When the announcement changes (new schedules): preselect all its approved screens.
  useEffect(() => {
    if (!form || isEdit || !selectedAnn) return;
    setForm((f) => (f.screenIds.length ? f : { ...f, screenIds: (selectedAnn.targetScreens || []).map((t) => t._id || t) }));
  }, [selectedAnn, isEdit, form]);

  // Live preview: conflicts and the next occurrences (debounced; saves nothing).
  const previewKey = form ? JSON.stringify(toBody(form, { includeAnnouncement: true })) : '';
  useEffect(() => {
    if (!form || Object.keys(clientProblems(form)).length) {
      setPreview(null);
      return undefined;
    }
    const controller = new AbortController();
    const t = setTimeout(() => {
      schedulesApi
        .preview({ ...toBody(form, { includeAnnouncement: true }), ...(isEdit ? { excludeId: id } : {}) }, { signal: controller.signal })
        .then(({ data }) => setPreview(data))
        .catch(() => setPreview(null));
    }, 400);
    return () => {
      clearTimeout(t);
      controller.abort();
    };
  }, [previewKey]); // eslint-disable-line react-hooks/exhaustive-deps

  if ((isEdit && existing.loading) || anns.loading) return <LoadingState label="Loading…" />;
  if (existing.error) return <ErrorState error={existing.error} onRetry={existing.reload} />;
  if (anns.error) return <ErrorState error={anns.error} onRetry={anns.reload} />;
  if (isEdit && existing.data && !existing.data.actions?.canEdit) {
    return <Notice type="error">This schedule is {existing.data.status} and can no longer be edited.</Notice>;
  }
  if (!form) return <LoadingState />;

  const set = (patch) => {
    setForm((f) => ({ ...f, ...patch }));
    setErrors((er) => ({ ...er, ...Object.fromEntries(Object.keys(patch).map((k) => [k, undefined])) }));
  };
  const setRec = (patch) => set({ recurrence: { ...form.recurrence, ...patch } });
  const toggleDay = (d) => setRec({ daysOfWeek: form.recurrence.daysOfWeek.includes(d) ? form.recurrence.daysOfWeek.filter((x) => x !== d) : [...form.recurrence.daysOfWeek, d].sort() });
  const err = (k) => errors[k];

  const submit = async (e) => {
    e.preventDefault();
    setFormError('');
    const problems = clientProblems(form);
    setErrors(problems);
    if (Object.keys(problems).length) return setFormError('Please correct the highlighted fields.');
    setBusy(true);
    try {
      const { data } = isEdit ? await schedulesApi.update(id, toBody(form, { includeAnnouncement: false })) : await schedulesApi.create(toBody(form, { includeAnnouncement: true }));
      toast.success(isEdit ? 'Schedule updated.' : 'Schedule created. It will start automatically.');
      navigate(`/schedules/${data._id}`, { replace: true });
    } catch (ex) {
      const fe = {};
      for (const [k, v] of Object.entries(fieldErrors(ex))) fe[k.replace('recurrence.', '')] = v;
      setErrors(fe);
      setFormError(ex.message);
    } finally {
      setBusy(false);
    }
  };

  const rec = form.recurrence;
  const weekdaysNeeded = rec.type === 'weekly' || (rec.type === 'custom' && rec.unit === 'week');

  return (
    <div className="space-y-4 pb-20 md:pb-0">
      <Link to={isEdit ? `/schedules/${id}` : '/schedules'} className="inline-flex items-center gap-1 text-sm font-medium text-navy-700 hover:underline">
        <ArrowLeft className="h-4 w-4" aria-hidden /> {isEdit ? 'Back to schedule' : 'Schedules'}
      </Link>
      <h1 className="text-xl font-bold text-slate-900 sm:text-2xl">{isEdit ? 'Edit schedule' : 'New schedule'}</h1>
      <Notice type="error" onClose={formError ? () => setFormError('') : undefined}>{formError}</Notice>

      <form onSubmit={submit} noValidate className="grid gap-4 lg:grid-cols-5">
        <div className="space-y-4 lg:col-span-3">
          <Card title="1. Approved announcement">
            <Field label="Announcement" error={err('announcementId')}>
              <SelectInput value={form.announcementId} onChange={(e) => set({ announcementId: e.target.value, screenIds: [] })} disabled={isEdit} error={err('announcementId')}>
                <option value="">Choose…</option>
                {isEdit && existing.data && <option value={existing.data.announcement._id}>{existing.data.announcement.title}</option>}
                {(anns.data || []).filter((a) => !isEdit || a._id !== existing.data?.announcement._id).map((a) => (
                  <option key={a._id} value={a._id}>{a.title} ({a.status})</option>
                ))}
              </SelectInput>
            </Field>
            {selectedAnn?.startAt && (
              <p className="mt-2 flex items-start gap-1.5 text-xs text-slate-500">
                <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden /> Approved display window: {formatWindow(selectedAnn.startAt, selectedAnn.endAt)}. Occurrences must stay inside it.
              </p>
            )}
            {(anns.data || []).length === 0 && <p className="mt-2 text-sm text-slate-500">No approved announcements yet.</p>}
          </Card>

          <Card title="2. Screens (approved for this announcement)">
            {!selectedAnn && <p className="text-sm text-slate-500">Choose an announcement first.</p>}
            <ul className="grid gap-2 sm:grid-cols-2">
              {targets.map((t) => {
                const tid = t._id || t;
                return (
                  <li key={tid}>
                    <label className="flex cursor-pointer items-center gap-2 rounded-lg px-3 py-2.5 text-sm ring-1 ring-slate-200 has-[:checked]:bg-navy-50 has-[:checked]:ring-navy-300">
                      <input type="checkbox" checked={form.screenIds.includes(tid)} onChange={() => set({ screenIds: form.screenIds.includes(tid) ? form.screenIds.filter((x) => x !== tid) : [...form.screenIds, tid] })} />
                      <span className="truncate">{t.name || tid}</span>
                    </label>
                  </li>
                );
              })}
            </ul>
            {err('screenIds') && <p className="mt-2 text-xs font-medium text-red-600">{err('screenIds')}</p>}
          </Card>

          <Card title="3. When (college time)">
            <div className="grid grid-cols-2 gap-3">
              <Field label="Start date" error={err('startDate')}>
                <TextInput type="date" value={form.startDate} onChange={(e) => set({ startDate: e.target.value, ...(form.endDate < e.target.value ? { endDate: e.target.value } : {}) })} error={err('startDate')} />
              </Field>
              <Field label={rec.type === 'none' ? 'End date' : 'Repeat until'} error={err('endDate')}>
                <TextInput type="date" value={form.endDate} min={form.startDate} onChange={(e) => set({ endDate: e.target.value })} error={err('endDate')} />
              </Field>
              <Field label="Start time" error={err('startTime')}>
                <TextInput type="time" value={form.startTime} onChange={(e) => set({ startTime: e.target.value })} error={err('startTime')} />
              </Field>
              <Field label="End time" error={err('endTime')} hint={rec.type !== 'none' && form.endTime < form.startTime ? 'Ends the next day' : undefined}>
                <TextInput type="time" value={form.endTime} onChange={(e) => set({ endTime: e.target.value })} error={err('endTime')} />
              </Field>
            </div>

            <div className="mt-4 space-y-3">
              <Field label="Repeat">
                <div className="grid grid-cols-4 gap-1 rounded-lg bg-slate-100 p-1 text-sm font-medium" role="radiogroup">
                  {RECURRENCE_OPTIONS.map((o) => (
                    <button key={o.value} type="button" role="radio" aria-checked={rec.type === o.value} onClick={() => setRec({ type: o.value, daysOfWeek: o.value === 'weekly' && !rec.daysOfWeek.length ? [weekdayOf(form.startDate)] : rec.daysOfWeek })} className={`rounded-md px-2 py-1.5 ${rec.type === o.value ? 'bg-white text-navy-900 shadow-sm' : 'text-slate-600'}`}>
                      {o.label}
                    </button>
                  ))}
                </div>
              </Field>
              {rec.type === 'custom' && (
                <div className="flex flex-wrap items-end gap-2">
                  <span className="pb-2.5 text-sm text-slate-600">Every</span>
                  <div className="w-20"><Field label="" error={err('interval')}><TextInput type="number" min={1} max={52} value={rec.interval} onChange={(e) => setRec({ interval: e.target.value })} aria-label="Interval" /></Field></div>
                  <div className="w-32">
                    <SelectInput value={rec.unit} onChange={(e) => setRec({ unit: e.target.value, daysOfWeek: e.target.value === 'week' && !rec.daysOfWeek.length ? [weekdayOf(form.startDate)] : rec.daysOfWeek })} aria-label="Unit">
                      <option value="day">day(s)</option>
                      <option value="week">week(s)</option>
                    </SelectInput>
                  </div>
                </div>
              )}
              {weekdaysNeeded && (
                <Field label="On" error={err('daysOfWeek')}>
                  <div className="flex flex-wrap gap-1.5">
                    {WEEKDAYS.map((d, i) => (
                      <button key={d} type="button" aria-pressed={rec.daysOfWeek.includes(i)} onClick={() => toggleDay(i)} className={`h-10 w-12 rounded-lg text-sm font-medium ring-1 ${rec.daysOfWeek.includes(i) ? 'bg-navy-900 text-white ring-navy-900' : 'bg-white text-slate-700 ring-slate-200'}`}>
                        {d}
                      </button>
                    ))}
                  </div>
                </Field>
              )}
              {rec.type !== 'none' && (
                <Field label="Skip dates (holidays)">
                  <div className="flex gap-2">
                    <TextInput type="date" value={skipDate} min={form.startDate} max={form.endDate} onChange={(e) => setSkipDate(e.target.value)} />
                    <Button type="button" variant="secondary" disabled={!skipDate} onClick={() => { setRec({ exceptDates: [...new Set([...rec.exceptDates, skipDate])].sort() }); setSkipDate(''); }}>Add</Button>
                  </div>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {rec.exceptDates.map((d) => (
                      <span key={d} className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-xs">
                        {d}
                        <button type="button" onClick={() => setRec({ exceptDates: rec.exceptDates.filter((x) => x !== d) })} aria-label={`Remove ${d}`}><X className="h-3 w-3" /></button>
                      </span>
                    ))}
                  </div>
                </Field>
              )}
            </div>
          </Card>

          <Card title="4. Overlaps">
            <div className="space-y-3">
              <Field label="If another schedule overlaps on the same screen">
                <div className="space-y-2">
                  {CONFLICT_OPTIONS.map((o) => (
                    <label key={o.value} className="flex items-start gap-2 text-sm">
                      <input type="radio" name="policy" className="mt-1" checked={form.conflictPolicy === o.value} onChange={() => set({ conflictPolicy: o.value })} />
                      {o.label}
                    </label>
                  ))}
                </div>
              </Field>
              <div className="w-40">
                <Field label="Priority (1–100)" error={err('priority')}>
                  <TextInput type="number" min={1} max={100} value={form.priority} onChange={(e) => set({ priority: e.target.value })} error={err('priority')} />
                </Field>
              </div>
              <p className="text-xs text-slate-500">Emergency alerts always take precedence while live; schedules continue afterwards.</p>
              <Field label="Notes (optional)">
                <textarea rows={2} maxLength={500} value={form.notes} onChange={(e) => set({ notes: e.target.value })} className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm" />
              </Field>
            </div>
          </Card>
        </div>

        <div className="space-y-4 lg:col-span-2">
          <Card title={<span className="inline-flex items-center gap-1.5"><CalendarCheck className="h-4 w-4" aria-hidden />Check</span>}>
            {!preview && <p className="text-sm text-slate-500">Fill in the form to see the next occurrences and any conflicts.</p>}
            {preview && (
              <div className="space-y-3 text-sm">
                <p className="font-medium text-slate-800">{preview.recurrenceLabel}</p>
                {preview.problems.length > 0 && <p className="text-red-700">{preview.problems[0].message}</p>}
                {preview.outsideApprovedWindow && <p className="flex gap-1.5 text-red-700"><AlertTriangle className="h-4 w-4 shrink-0" aria-hidden />{preview.outsideApprovedWindow.message}</p>}
                {preview.conflicts.length > 0 ? (
                  <div className="rounded-lg bg-red-50 p-3 text-red-800 ring-1 ring-red-200">
                    <p className="font-semibold">Conflicts with {preview.conflicts.length} schedule(s)</p>
                    <ul className="mt-1 space-y-1 text-xs">
                      {preview.conflicts.map((c) => (
                        <li key={c.scheduleId}>
                          <Link to={`/schedules/${c.scheduleId}`} className="underline">{c.title}</Link> — from {formatDateTime(c.overlapStart)}
                        </li>
                      ))}
                    </ul>
                    <p className="mt-2 text-xs">Change the time, or use the priority rule with a different priority on both schedules.</p>
                  </div>
                ) : (
                  !preview.problems.length && <p className="text-emerald-700">No conflicts on the chosen screens.</p>
                )}
                {preview.preview.length > 0 && (
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Next occurrences</p>
                    <ul className="mt-1 space-y-0.5 text-xs text-slate-700">
                      {preview.preview.map((o) => (
                        <li key={o.key}>{formatDateTime(o.start)} → {timeOf(o.end)}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}
          </Card>
          <div className="flex justify-end gap-2">
            <Link to={isEdit ? `/schedules/${id}` : '/schedules'} className="rounded-lg px-4 py-2.5 text-sm font-medium text-slate-600 hover:bg-slate-100">Cancel</Link>
            <Button type="submit" loading={busy}>
              <Save className="h-4 w-4" aria-hidden /> {isEdit ? 'Save changes' : 'Create schedule'}
            </Button>
          </div>
          {isEdit && <p className="text-xs text-slate-500">Saving stops the current occurrence (if any) and plans the new times. The history is kept.</p>}
        </div>
      </form>
    </div>
  );
}
