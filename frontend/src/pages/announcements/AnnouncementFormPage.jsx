import { ArrowLeft, Save, Send } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom';
import { aiApi, announcementsApi, screensApi } from '../../api/endpoints.js';
import { PERM } from '../../auth/permissions.js';
import { useAuth } from '../../auth/useAuth.js';
import VoiceInput from '../../components/ai/VoiceInput.jsx';
import LedPreview from '../../components/announcements/LedPreview.jsx';
import { Card } from '../../components/ui/Card.jsx';
import { Button, Field, Notice, SelectInput, TextInput, fieldErrors } from '../../components/ui/Form.jsx';
import { ErrorState, LoadingState } from '../../components/ui/States.jsx';
import { useToast } from '../../components/ui/ToastContext.js';
import { useApi } from '../../hooks/useApi.js';
import { CATEGORIES, PRIORITIES } from '../../utils/announcementMeta.js';
import { COLLEGE_TZ, collegeInputFromNow, isBefore, toCollegeInput } from '../../utils/datetime.js';

const HEX = /^#(?:[0-9a-fA-F]{3}){1,2}$/;

const EMPTY = {
  title: '',
  message: '',
  description: '',
  category: 'general',
  priority: 'normal',
  displayType: 'scrolling_text',
  targetScreens: [],
  startAt: '',
  endAt: '',
  textColor: '#FFD400',
  backgroundColor: '#000000',
  fontSizePx: 40,
  durationSeconds: 30,
  scrollSpeed: 5,
  staticEffect: 'none',
};

function fromAnnouncement(a) {
  const d = a.displaySettings || {};
  return {
    title: a.title,
    message: a.content?.text || '',
    description: a.description || '',
    category: a.category,
    priority: a.priority === 'emergency' ? 'high' : a.priority,
    displayType: a.contentType === 'static_text' ? 'static_text' : 'scrolling_text',
    targetScreens: (a.targetScreens || []).map((s) => s._id),
    startAt: toCollegeInput(a.startAt, a.timezone || COLLEGE_TZ),
    endAt: toCollegeInput(a.endAt, a.timezone || COLLEGE_TZ),
    textColor: d.textColor || EMPTY.textColor,
    backgroundColor: d.backgroundColor || EMPTY.backgroundColor,
    fontSizePx: d.fontSizePx || EMPTY.fontSizePx,
    durationSeconds: d.durationSeconds || EMPTY.durationSeconds,
    scrollSpeed: d.scrollSpeed || EMPTY.scrollSpeed,
    staticEffect: ['fade', 'blink'].includes(d.animation) ? d.animation : 'none',
  };
}

/** Form state → API body (dates are wall-clock in the college timezone). */
function toBody(f) {
  return {
    title: f.title.trim(),
    description: f.description.trim(),
    category: f.category,
    ...(f.category === 'emergency' ? {} : { priority: f.priority }),
    contentType: f.displayType,
    content: { text: f.message.trim() },
    targetScreens: f.targetScreens,
    startAt: f.startAt || null,
    endAt: f.endAt || null,
    displaySettings: {
      textColor: f.textColor,
      backgroundColor: f.backgroundColor,
      fontSizePx: Number(f.fontSizePx),
      durationSeconds: Number(f.durationSeconds),
      scrollSpeed: Number(f.scrollSpeed),
      animation: f.displayType === 'scrolling_text' ? 'scroll_left' : f.staticEffect,
    },
  };
}

// Server field names → form field names
const FIELD_MAP = {
  'content.text': 'message',
  contentType: 'displayType',
  'displaySettings.textColor': 'textColor',
  'displaySettings.backgroundColor': 'backgroundColor',
  'displaySettings.fontSizePx': 'fontSizePx',
  'displaySettings.durationSeconds': 'durationSeconds',
  'displaySettings.scrollSpeed': 'scrollSpeed',
};
function mapServerErrors(err) {
  const out = {};
  for (const [k, v] of Object.entries(fieldErrors(err))) out[FIELD_MAP[k] || k.split('.')[0]] = v;
  return out;
}

function validate(f, { forSubmit }) {
  const e = {};
  if (f.title.trim().length < 3) e.title = 'Title must be at least 3 characters';
  else if (f.title.trim().length > 150) e.title = 'Title must be at most 150 characters';
  if (!f.message.trim()) e.message = 'Message is required';
  else if (f.message.length > 1000) e.message = 'Message must be at most 1000 characters';
  if (f.description.length > 2000) e.description = 'At most 2000 characters';
  if (!HEX.test(f.textColor)) e.textColor = 'Invalid colour';
  if (!HEX.test(f.backgroundColor)) e.backgroundColor = 'Invalid colour';
  if (f.textColor.toLowerCase() === f.backgroundColor.toLowerCase()) e.textColor = 'Text and background colours are identical';
  const fs = Number(f.fontSizePx);
  if (!Number.isInteger(fs) || fs < 8 || fs > 400) e.fontSizePx = 'Font size must be 8–400 px';
  const dur = Number(f.durationSeconds);
  if (!Number.isInteger(dur) || dur < 3 || dur > 3600) e.durationSeconds = 'Duration must be 3–3600 seconds';
  if (f.startAt && f.endAt && !isBefore(f.startAt, f.endAt)) e.endAt = 'End must be after start';
  if (forSubmit) {
    if (!f.targetScreens.length) e.targetScreens = 'Choose at least one LED screen';
    if (!f.startAt) e.startAt = 'Start date and time are required to submit';
    if (!f.endAt) e.endAt = e.endAt || 'End date and time are required to submit';
    else if (f.endAt <= toCollegeInput(new Date())) e.endAt = 'End time must be in the future';
  }
  return e;
}

export default function AnnouncementFormPage() {
  const { id } = useParams();
  const isEdit = Boolean(id);
  const navigate = useNavigate();
  const toast = useToast();
  const { can } = useAuth();

  const canNormal = can(PERM.ANN_CREATE);
  const canEmergency = can(PERM.EMERGENCY_CREATE);
  const categories = CATEGORIES.filter((c) => (c.value === 'emergency' ? canEmergency : canNormal));

  const screens = useApi((opts) => screensApi.list({ assignable: 'true', limit: 100 }, opts), []);
  // Phase 7: voice input for the message (server transcription only offered when AI is configured)
  const canAi = can([PERM.AI_USE, PERM.ANN_CREATE]);
  const aiStatus = useApi((opts) => (canAi ? aiApi.status(opts) : Promise.resolve({ data: null })), [canAi]);
  const [voiceLang, setVoiceLang] = useState('en');
  const existing = useApi((opts) => (isEdit ? announcementsApi.get(id, opts) : Promise.resolve({ data: null })), [id]);

  const [form, setForm] = useState(null);
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState('');

  // Initialise once data is ready
  useEffect(() => {
    if (form) return;
    if (isEdit && existing.data) setForm(fromAnnouncement(existing.data));
    if (!isEdit) {
      setForm({
        ...EMPTY,
        category: canNormal ? 'general' : 'emergency',
        startAt: collegeInputFromNow(1),
        endAt: collegeInputFromNow(25),
      });
    }
  }, [isEdit, existing.data, form, canNormal]);

  const set = (key) => (e) => {
    const value = e.target.type === 'checkbox' ? e.target.checked : e.target.value;
    setForm((f) => ({ ...f, [key]: value }));
    setErrors((er) => ({ ...er, [key]: undefined }));
  };

  const toggleScreen = (sid) => {
    setForm((f) => ({ ...f, targetScreens: f.targetScreens.includes(sid) ? f.targetScreens.filter((x) => x !== sid) : [...f.targetScreens, sid] }));
    setErrors((er) => ({ ...er, targetScreens: undefined }));
  };

  const selectedScreens = useMemo(
    () => (screens.data || []).filter((s) => form?.targetScreens.includes(s._id)),
    [screens.data, form?.targetScreens],
  );

  const previewItem = useMemo(() => {
    if (!form) return null;
    const b = toBody(form);
    return { title: b.title, contentType: b.contentType, content: { text: b.content.text || 'Your message appears here' }, displaySettings: b.displaySettings };
  }, [form]);

  if (existing.loading || (isEdit && !form && !existing.error)) return <LoadingState label="Loading announcement…" />;
  if (existing.error) return <ErrorState error={existing.error} onRetry={existing.reload} />;
  if (isEdit && existing.data && !existing.data.actions?.canEdit) {
    return (
      <div className="space-y-4">
        <Notice type="error">
          This announcement is {existing.data.status} and can no longer be edited{existing.data.actions?.isOwner ? '' : ' by you'}.
        </Notice>
        <Link to={`/announcements/${id}`} className="text-sm font-medium text-navy-700 hover:underline">Back to announcement</Link>
      </div>
    );
  }
  // Phase 7: AI-generated announcements keep their two language versions in the AI editor.
  if (isEdit && existing.data?.generatedByAI) return <Navigate to={`/announcements/ai?id=${id}`} replace />;
  // Image/video announcements (Phase 5) are edited in the Preview Studio, which supports media.
  if (isEdit && existing.data && ['image', 'video'].includes(existing.data.contentType)) return <Navigate to={`/studio?id=${id}`} replace />;
  if (!form) return <LoadingState />;

  const save = async (andSubmit) => {
    setFormError('');
    const errs = validate(form, { forSubmit: andSubmit });
    setErrors(errs);
    if (Object.keys(errs).length) {
      setFormError('Please correct the highlighted fields.');
      return;
    }
    setBusy(andSubmit ? 'submit' : 'save');
    let saved = null;
    try {
      const body = toBody(form);
      saved = isEdit ? (await announcementsApi.update(id, body)).data : (await announcementsApi.create(body)).data;
      if (andSubmit) {
        await announcementsApi.submit(saved._id);
        toast.success('Submitted for approval. The Principal has been notified.');
      } else {
        toast.success(isEdit ? 'Changes saved.' : 'Draft saved.');
      }
      navigate(`/announcements/${saved._id}`, { replace: true });
    } catch (err) {
      setErrors(mapServerErrors(err));
      if (saved && andSubmit) {
        // Saved, but submission failed (e.g. incomplete): continue editing the saved draft.
        toast.error('Draft saved, but it could not be submitted yet.');
        if (!isEdit) navigate(`/announcements/${saved._id}/edit`, { replace: true });
      }
      setFormError(err.message || 'Something went wrong');
    } finally {
      setBusy('');
    }
  };

  const err = (k) => errors[k];

  return (
    <div className="space-y-4 pb-20 md:pb-0">
      <Link to={isEdit ? `/announcements/${id}` : '/announcements'} className="inline-flex items-center gap-1 text-sm font-medium text-navy-700 hover:underline">
        <ArrowLeft className="h-4 w-4" aria-hidden /> {isEdit ? 'Back to announcement' : 'All announcements'}
      </Link>
      <div>
        <h1 className="text-xl font-bold text-slate-900 sm:text-2xl">{isEdit ? 'Edit announcement' : 'New announcement'}</h1>
        {isEdit && existing.data?.status === 'rejected' && (
          <p className="mt-1 text-sm text-red-700">Rejected: {existing.data.rejectionReason}. Saving turns it back into a draft.</p>
        )}
      </div>

      <Notice type="error" onClose={formError ? () => setFormError('') : undefined}>{formError}</Notice>

      <form onSubmit={(e) => { e.preventDefault(); save(false); }} noValidate className="grid gap-4 lg:grid-cols-5">
        <div className="space-y-4 lg:col-span-3">
          <Card title="Content">
            <div className="space-y-3">
              <Field label="Title" htmlFor="a-title" error={err('title')} hint={`${form.title.length}/150`}>
                <TextInput id="a-title" maxLength={150} value={form.title} onChange={set('title')} error={err('title')} placeholder="e.g. Mid-semester examinations" />
              </Field>
              <Field label="Message shown on the LED screen" htmlFor="a-msg" error={err('message')} hint={`${form.message.length}/1000`}>
                <textarea
                  id="a-msg"
                  rows={3}
                  maxLength={1000}
                  value={form.message}
                  onChange={set('message')}
                  aria-invalid={Boolean(err('message'))}
                  className={`w-full rounded-lg border bg-white px-3 py-2.5 text-sm outline-none focus:ring-2 ${err('message') ? 'border-red-300 focus:ring-red-100' : 'border-slate-200 focus:border-navy-500 focus:ring-navy-100'}`}
                  placeholder="Mid-semester exams begin Monday 9:30 AM. Check the notice board for your hall."
                />
                <div className="flex flex-wrap items-center gap-2">
                  <select aria-label="Voice language" value={voiceLang} onChange={(e) => setVoiceLang(e.target.value)} className="rounded-md border border-slate-200 bg-white px-2 py-1.5 text-xs">
                    <option value="en">English</option>
                    <option value="te">తెలుగు</option>
                  </select>
                  <VoiceInput
                    compact
                    language={voiceLang}
                    serverTranscription={Boolean(aiStatus.data?.transcription)}
                    onText={(text) => setForm((f) => ({ ...f, message: `${f.message ? `${f.message.trimEnd()} ` : ''}${text}`.slice(0, 1000) }))}
                  />
                </div>
              </Field>
              <Field label="Additional details for approvers (optional, not displayed)" htmlFor="a-desc" error={err('description')}>
                <textarea id="a-desc" rows={2} maxLength={2000} value={form.description} onChange={set('description')} className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-navy-500 focus:ring-2 focus:ring-navy-100" />
              </Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Category" htmlFor="a-cat" error={err('category')}>
                  <SelectInput id="a-cat" value={form.category} onChange={set('category')} error={err('category')}>
                    {categories.map((c) => (
                      <option key={c.value} value={c.value}>{c.label}</option>
                    ))}
                  </SelectInput>
                </Field>
                <Field label="Priority" htmlFor="a-pri" error={err('priority')} hint={form.category === 'emergency' ? 'Emergency alerts always use emergency priority' : undefined}>
                  <SelectInput id="a-pri" value={form.category === 'emergency' ? 'high' : form.priority} onChange={set('priority')} disabled={form.category === 'emergency'}>
                    {PRIORITIES.map((p) => (
                      <option key={p.value} value={p.value}>{p.label}</option>
                    ))}
                  </SelectInput>
                </Field>
              </div>
            </div>
          </Card>

          <Card title="Target LED screens">
            {screens.loading && <LoadingState label="Loading screens…" />}
            {screens.error && <ErrorState error={screens.error} onRetry={screens.reload} />}
            {screens.data?.length === 0 && (
              <p className="text-sm text-slate-500">No screens are assigned to your department. Ask the administrator to assign one.</p>
            )}
            {screens.data?.length > 0 && (
              <fieldset>
                <legend className="sr-only">Target screens</legend>
                <div className="grid gap-2 sm:grid-cols-2">
                  {screens.data.map((s) => {
                    const on = form.targetScreens.includes(s._id);
                    return (
                      <label key={s._id} className={`flex cursor-pointer items-start gap-2 rounded-xl p-3 text-sm ring-1 ${on ? 'bg-navy-50 ring-navy-300' : 'bg-white ring-slate-200'}`}>
                        <input type="checkbox" className="mt-0.5 h-4 w-4 rounded border-slate-300" checked={on} onChange={() => toggleScreen(s._id)} />
                        <span>
                          <span className="block font-medium text-slate-800">{s.name}</span>
                          <span className="block text-xs text-slate-500">
                            {s.building || 'No building'} · {s.dimensions?.widthPx}×{s.dimensions?.heightPx}px{s.isDemo ? ' · demo (simulated)' : ''}
                          </span>
                        </span>
                      </label>
                    );
                  })}
                </div>
              </fieldset>
            )}
            {err('targetScreens') && <p className="mt-2 text-xs font-medium text-red-600" role="alert">{err('targetScreens')}</p>}
          </Card>

          <Card title={`Schedule (college time, ${COLLEGE_TZ})`}>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Start date and time" htmlFor="a-start" error={err('startAt')}>
                <TextInput id="a-start" type="datetime-local" value={form.startAt} onChange={set('startAt')} error={err('startAt')} />
              </Field>
              <Field label="End date and time" htmlFor="a-end" error={err('endAt')}>
                <TextInput id="a-end" type="datetime-local" min={form.startAt || undefined} value={form.endAt} onChange={set('endAt')} error={err('endAt')} />
              </Field>
            </div>
            <p className="mt-2 text-xs text-slate-500">Drafts can be saved without a schedule. Start, end and at least one screen are required to submit.</p>
          </Card>

          <Card title="Display">
            <div className="space-y-3">
              <fieldset>
                <legend className="mb-1 text-sm font-medium text-slate-700">Display type</legend>
                <div className="grid grid-cols-2 gap-2">
                  {[
                    ['scrolling_text', 'Scrolling text'],
                    ['static_text', 'Static text'],
                  ].map(([v, label]) => (
                    <label key={v} className={`flex cursor-pointer items-center gap-2 rounded-lg p-3 text-sm ring-1 ${form.displayType === v ? 'bg-navy-50 ring-navy-300' : 'ring-slate-200'}`}>
                      <input type="radio" name="displayType" value={v} checked={form.displayType === v} onChange={set('displayType')} />
                      {label}
                    </label>
                  ))}
                </div>
              </fieldset>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Text colour" htmlFor="a-tc" error={err('textColor')}>
                  <div className="flex gap-2">
                    <input id="a-tc" type="color" value={form.textColor} onChange={set('textColor')} className="h-10 w-12 shrink-0 rounded border border-slate-200" />
                    <TextInput aria-label="Text colour hex" value={form.textColor} onChange={set('textColor')} error={err('textColor')} maxLength={7} />
                  </div>
                </Field>
                <Field label="Background colour" htmlFor="a-bg" error={err('backgroundColor')}>
                  <div className="flex gap-2">
                    <input id="a-bg" type="color" value={form.backgroundColor} onChange={set('backgroundColor')} className="h-10 w-12 shrink-0 rounded border border-slate-200" />
                    <TextInput aria-label="Background colour hex" value={form.backgroundColor} onChange={set('backgroundColor')} error={err('backgroundColor')} maxLength={7} />
                  </div>
                </Field>
              </div>
              <Field label={`Font size: ${form.fontSizePx}px`} htmlFor="a-fs" error={err('fontSizePx')}>
                <input id="a-fs" type="range" min={8} max={200} value={form.fontSizePx} onChange={set('fontSizePx')} />
              </Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Display duration (seconds)" htmlFor="a-dur" error={err('durationSeconds')} hint="Time on screen per rotation">
                  <TextInput id="a-dur" type="number" inputMode="numeric" min={3} max={3600} value={form.durationSeconds} onChange={set('durationSeconds')} error={err('durationSeconds')} />
                </Field>
                {form.displayType === 'scrolling_text' ? (
                  <Field label={`Scroll speed: ${form.scrollSpeed}`} htmlFor="a-sp">
                    <input id="a-sp" type="range" min={1} max={10} value={form.scrollSpeed} onChange={set('scrollSpeed')} className="mt-3" />
                  </Field>
                ) : (
                  <Field label="Effect" htmlFor="a-fx">
                    <SelectInput id="a-fx" value={form.staticEffect} onChange={set('staticEffect')}>
                      <option value="none">None</option>
                      <option value="fade">Fade</option>
                      <option value="blink">Blink</option>
                    </SelectInput>
                  </Field>
                )}
              </div>
            </div>
          </Card>
        </div>

        <div className="lg:col-span-2">
          <div className="space-y-4 lg:sticky lg:top-4">
            <Card title="LED preview">
              <LedPreview item={previewItem} screens={selectedScreens} />
            </Card>

            {/* Actions: sticky bar on phones, inline on desktop */}
            <div className="pb-safe fixed inset-x-0 bottom-16 z-20 flex gap-2 border-t border-slate-200 bg-white p-3 md:static md:border-0 md:bg-transparent md:p-0">
              <Button type="submit" variant="secondary" loading={busy === 'save'} disabled={Boolean(busy)} className="flex-1">
                <Save className="h-4 w-4" aria-hidden /> Save draft
              </Button>
              <Button type="button" loading={busy === 'submit'} disabled={Boolean(busy)} onClick={() => save(true)} className="flex-1">
                <Send className="h-4 w-4" aria-hidden /> Save &amp; submit
              </Button>
            </div>
          </div>
        </div>
      </form>
    </div>
  );
}
