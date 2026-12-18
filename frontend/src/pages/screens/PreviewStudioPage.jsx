import { ArrowLeft, Eye, ImagePlus, Loader2, Maximize2, Save, Send, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { announcementsApi, displayApi, mediaApi, screensApi } from '../../api/endpoints.js';
import { PERM } from '../../auth/permissions.js';
import { useAuth } from '../../auth/useAuth.js';
import DisplayEngine from '../../components/led/DisplayEngine.jsx';
import LedDisplay, { DEFAULT_SETTINGS } from '../../components/led/LedDisplay.jsx';
import { Card } from '../../components/ui/Card.jsx';
import { Button, Field, Notice, SelectInput, TextInput, fieldErrors } from '../../components/ui/Form.jsx';
import { ErrorState, LoadingState } from '../../components/ui/States.jsx';
import { useToast } from '../../components/ui/ToastContext.js';
import { ANIMATION_OPTIONS, FONT_OPTIONS, TEMPLATE_OPTIONS, TEMPLATE_PRESETS, TRANSITION_OPTIONS } from '../../display/displayMeta.js';
import { useApi } from '../../hooks/useApi.js';
import { absoluteMediaUrl } from '../../realtime/socketUrl.js';
import { CATEGORIES, PRIORITIES } from '../../utils/announcementMeta.js';
import { COLLEGE_TZ, collegeInputFromNow, isBefore, toCollegeInput } from '../../utils/datetime.js';

/**
 * DISPLAY PREVIEW STUDIO  —  /studio  (new)  and  /studio?id=<announcementId>  (edit a draft)
 * Compose LED content with every display option, preview it on the real dimensions of the
 * selected screens, then save as draft or submit for the Principal's approval.
 * Nothing here is sent to any screen: publishing happens only after approval, by an operator.
 */
const HEX = /^#(?:[0-9a-fA-F]{3}){1,2}$/;
const PRESET_SIZES = [
  { _id: 'p1', name: 'Gate banner 384×96', dimensions: { widthPx: 384, heightPx: 96 } },
  { _id: 'p2', name: 'Lobby panel 256×128', dimensions: { widthPx: 256, heightPx: 128 } },
  { _id: 'p3', name: 'Full HD 1920×1080', dimensions: { widthPx: 1920, heightPx: 1080 } },
  { _id: 'p4', name: 'Portrait kiosk 1080×1920', dimensions: { widthPx: 1080, heightPx: 1920 } },
];
const MAX_MB = { image: 10, video: 50 };
const ACCEPT = { image: 'image/png,image/jpeg,image/webp,image/gif', video: 'video/mp4,video/webm' };

const EMPTY = {
  title: '',
  description: '',
  category: 'general',
  priority: 'normal',
  contentType: 'scrolling_text',
  text: '',
  media: null, // { _id, url, kind, originalName }
  template: 'none',
  targetScreens: [],
  startAt: '',
  endAt: '',
  ...DEFAULT_SETTINGS,
};

function fromAnnouncement(a) {
  const d = a.displaySettings || {};
  const mediaId = a.content?.media?._id ?? a.content?.media ?? null;
  return {
    ...EMPTY,
    title: a.title,
    description: a.description || '',
    category: a.category,
    priority: a.priority === 'emergency' ? 'high' : a.priority,
    contentType: a.contentType || 'scrolling_text',
    text: a.content?.text || '',
    media: mediaId ? { _id: String(mediaId), url: a.content?.mediaUrl || null, kind: a.contentType, originalName: a.content?.media?.originalName || 'Uploaded file' } : null,
    template: a.template || 'none',
    targetScreens: (a.targetScreens || []).map((s) => s._id || s),
    startAt: toCollegeInput(a.startAt, a.timezone || COLLEGE_TZ),
    endAt: toCollegeInput(a.endAt, a.timezone || COLLEGE_TZ),
    ...Object.fromEntries(Object.keys(DEFAULT_SETTINGS).map((k) => [k, d[k] ?? DEFAULT_SETTINGS[k]])),
  };
}

const isMedia = (t) => t === 'image' || t === 'video';

function settingsOf(f) {
  return {
    textColor: f.textColor,
    backgroundColor: f.backgroundColor,
    fontSizePx: Number(f.fontSizePx),
    fontWeight: f.fontWeight,
    fontFamily: f.fontFamily,
    animation: f.contentType === 'scrolling_text' ? (f.animation === 'scroll_right' ? 'scroll_right' : 'scroll_left') : ['fade', 'blink'].includes(f.animation) ? f.animation : 'none',
    scrollSpeed: Number(f.scrollSpeed),
    durationSeconds: Number(f.durationSeconds),
    textAlign: f.textAlign,
    transition: f.transition,
    showLogo: Boolean(f.showLogo),
    logoPosition: f.logoPosition,
    mediaFit: f.mediaFit,
  };
}

function toBody(f) {
  return {
    title: f.title.trim(),
    description: f.description.trim(),
    category: f.category,
    ...(f.category === 'emergency' ? {} : { priority: f.priority }),
    contentType: f.contentType,
    content: { text: f.text.trim(), media: isMedia(f.contentType) ? f.media?._id || null : null },
    template: f.template,
    targetScreens: f.targetScreens,
    startAt: f.startAt || null,
    endAt: f.endAt || null,
    displaySettings: settingsOf(f),
  };
}

function validate(f, { forSubmit }) {
  const e = {};
  if (f.title.trim().length < 3) e.title = 'Title must be at least 3 characters';
  if (f.title.trim().length > 150) e.title = 'Title must be at most 150 characters';
  if (!isMedia(f.contentType) && !f.text.trim()) e.text = 'Message is required';
  if (f.text.length > 1000) e.text = 'At most 1000 characters';
  if (isMedia(f.contentType) && !f.media) e.media = `Upload a ${f.contentType} first`;
  if (!HEX.test(f.textColor)) e.textColor = 'Invalid colour';
  if (!HEX.test(f.backgroundColor)) e.backgroundColor = 'Invalid colour';
  if (!isMedia(f.contentType) && HEX.test(f.textColor) && f.textColor.toLowerCase() === f.backgroundColor.toLowerCase()) e.textColor = 'Text and background colours are identical';
  const fs = Number(f.fontSizePx);
  if (!Number.isInteger(fs) || fs < 8 || fs > 400) e.fontSizePx = 'Font size must be 8–400 px';
  const dur = Number(f.durationSeconds);
  if (!Number.isInteger(dur) || dur < 3 || dur > 3600) e.durationSeconds = 'Duration must be 3–3600 seconds';
  if (f.startAt && f.endAt && !isBefore(f.startAt, f.endAt)) e.endAt = 'End must be after start';
  if (forSubmit) {
    if (!f.targetScreens.length) e.targetScreens = 'Choose at least one screen';
    if (!f.startAt) e.startAt = 'Start is required to submit';
    if (!f.endAt) e.endAt = e.endAt || 'End is required to submit';
  }
  return e;
}

const FIELD_MAP = { 'content.text': 'text', 'content.media': 'media' };
function mapServerErrors(err) {
  const out = {};
  for (const [k, v] of Object.entries(fieldErrors(err))) out[FIELD_MAP[k] || k.split('.').pop()] = v;
  return out;
}

function Color({ label, value, onChange, error }) {
  return (
    <Field label={label} error={error}>
      <div className="flex items-center gap-2">
        <input type="color" aria-label={`${label} picker`} className="h-9 w-12 shrink-0 rounded-lg border border-slate-200" value={HEX.test(value) && value.length === 7 ? value : '#000000'} onChange={onChange} />
        <TextInput value={value} onChange={onChange} maxLength={7} error={error} aria-label={label} />
      </div>
    </Field>
  );
}

export default function PreviewStudioPage() {
  const [params] = useSearchParams();
  const editId = params.get('id');
  const navigate = useNavigate();
  const toast = useToast();
  const { can } = useAuth();
  const canNormal = can(PERM.ANN_CREATE);
  const canEmergency = can(PERM.EMERGENCY_CREATE);
  const categories = CATEGORIES.filter((c) => (c.value === 'emergency' ? canEmergency : canNormal));

  const screens = useApi((opts) => screensApi.list({ assignable: 'true', limit: 100 }, opts), []);
  const branding = useApi((opts) => displayApi.branding(opts), []);
  const existing = useApi((opts) => (editId ? announcementsApi.get(editId, opts) : Promise.resolve({ data: null })), [editId]);

  const [form, setForm] = useState(null);
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState('');
  const [upload, setUpload] = useState(null); // { progress, name } while uploading
  const [previewOn, setPreviewOn] = useState(null); // screen/preset used for preview
  const [fullPreview, setFullPreview] = useState(false);

  useEffect(() => {
    if (form) return;
    if (editId && existing.data) setForm(fromAnnouncement(existing.data));
    if (!editId) setForm({ ...EMPTY, category: canNormal ? 'general' : 'emergency', template: canNormal ? 'none' : 'emergency_alert', startAt: collegeInputFromNow(1), endAt: collegeInputFromNow(25) });
  }, [editId, existing.data, form, canNormal]);

  const update = (patch) => {
    setForm((f) => ({ ...f, ...patch }));
    setErrors((er) => ({ ...er, ...Object.fromEntries(Object.keys(patch).map((k) => [k, undefined])) }));
  };
  const set = (key) => (e) => {
    const t = e.target;
    update({ [key]: t.type === 'checkbox' ? t.checked : t.type === 'range' || t.type === 'number' ? Number(t.value) : t.value });
  };

  const applyTemplate = (value) => {
    const p = TEMPLATE_PRESETS[value] || {};
    update({ template: value, ...(p.textColor ? { textColor: p.textColor, backgroundColor: p.backgroundColor, fontFamily: p.fontFamily } : {}) });
  };

  const selectedScreens = useMemo(() => (screens.data || []).filter((s) => form?.targetScreens.includes(s._id)), [screens.data, form?.targetScreens]);
  const previewTargets = selectedScreens.length ? selectedScreens : PRESET_SIZES;
  const target = previewTargets.find((t) => t._id === previewOn) || previewTargets[0];

  const previewItem = useMemo(() => {
    if (!form) return null;
    return {
      id: 'preview',
      title: form.title || 'Preview',
      contentType: form.contentType,
      text: form.text || (isMedia(form.contentType) ? '' : 'Your message appears here'),
      media: form.media?.url ? { url: absoluteMediaUrl(form.media.url), kind: form.contentType } : null,
      template: form.template,
      isEmergency: form.category === 'emergency',
      displaySettings: settingsOf(form),
    };
  }, [form]);

  if (existing.loading && editId) return <LoadingState label="Loading announcement…" />;
  if (existing.error) return <ErrorState error={existing.error} onRetry={existing.reload} />;
  if (editId && existing.data && !existing.data.actions?.canEdit) {
    return (
      <div className="space-y-4">
        <Notice type="error">This announcement is {existing.data.status} and can no longer be edited.</Notice>
        <Link to={`/announcements/${editId}`} className="text-sm font-medium text-navy-700 hover:underline">Back to announcement</Link>
      </div>
    );
  }
  if (!form) return <LoadingState />;

  const onFile = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const kind = form.contentType;
    // Quick client checks for a friendly message; the SERVER validates the real file bytes.
    const okType = kind === 'image' ? /^image\/(png|jpeg|webp|gif)$/.test(file.type) : /^video\/(mp4|webm)$/.test(file.type);
    if (!okType) return setErrors((er) => ({ ...er, media: kind === 'image' ? 'Choose a PNG, JPEG, WebP or GIF image.' : 'Choose an MP4 or WebM video.' }));
    if (file.size > MAX_MB[kind] * 1024 * 1024) return setErrors((er) => ({ ...er, media: `File is larger than ${MAX_MB[kind]} MB.` }));
    setUpload({ progress: 0, name: file.name });
    try {
      const { data } = await mediaApi.upload(file, { onProgress: (p) => setUpload({ progress: p, name: file.name }) });
      if (data.kind !== kind) throw { message: `The file is a ${data.kind}, but the content type is ${kind}.` };
      update({ media: { _id: data._id, url: data.url, kind: data.kind, originalName: data.originalName } });
      toast.success('File uploaded and verified.');
    } catch (err) {
      setErrors((er) => ({ ...er, media: err.message || 'Upload failed' }));
    } finally {
      setUpload(null);
    }
  };

  const save = async (andSubmit) => {
    setFormError('');
    const errs = validate(form, { forSubmit: andSubmit });
    setErrors(errs);
    if (Object.keys(errs).length) return setFormError('Please correct the highlighted fields.');
    setBusy(andSubmit ? 'submit' : 'save');
    let saved = null;
    try {
      const body = toBody(form);
      saved = editId ? (await announcementsApi.update(editId, body)).data : (await announcementsApi.create(body)).data;
      if (andSubmit) {
        await announcementsApi.submit(saved._id);
        toast.success('Submitted for approval.');
      } else toast.success(editId ? 'Changes saved.' : 'Draft saved.');
      navigate(`/announcements/${saved._id}`, { replace: true });
    } catch (err) {
      setErrors(mapServerErrors(err));
      if (saved && andSubmit) {
        toast.error('Draft saved, but it could not be submitted yet.');
        if (!editId) navigate(`/studio?id=${saved._id}`, { replace: true });
      }
      setFormError(err.message || 'Something went wrong');
    } finally {
      setBusy('');
    }
  };

  const err = (k) => errors[k];
  const text = !isMedia(form.contentType);
  const animOpts = ANIMATION_OPTIONS[form.contentType] || [];
  const logoAvailable = Boolean(branding.data?.logoUrl);

  return (
    <div className="space-y-4 pb-20 md:pb-0">
      <Link to="/announcements" className="inline-flex items-center gap-1 text-sm font-medium text-navy-700 hover:underline">
        <ArrowLeft className="h-4 w-4" aria-hidden /> Announcements
      </Link>
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h1 className="text-xl font-bold text-slate-900 sm:text-2xl">Display Preview Studio</h1>
          <p className="text-sm text-slate-500">Design LED content and preview it on the selected screens. Publishing needs approval.</p>
        </div>
        <span className="rounded bg-violet-600 px-2 py-0.5 text-[11px] font-bold uppercase tracking-wider text-white">Simulated preview</span>
      </div>

      <Notice type="error" onClose={formError ? () => setFormError('') : undefined}>{formError}</Notice>

      <form onSubmit={(e) => { e.preventDefault(); save(false); }} noValidate className="grid gap-4 xl:grid-cols-5">
        {/* -------- preview (sticky on large screens) -------- */}
        <div className="space-y-3 xl:order-2 xl:col-span-3">
          <Card
            title="Preview"
            action={
              <div className="flex items-center gap-2">
                <select value={target._id} onChange={(e) => setPreviewOn(e.target.value)} className="rounded-md border border-slate-200 bg-white px-2 py-1 text-xs" aria-label="Preview on">
                  {previewTargets.map((t) => (
                    <option key={t._id} value={t._id}>{t.name} ({t.dimensions?.widthPx}×{t.dimensions?.heightPx})</option>
                  ))}
                </select>
                <button type="button" onClick={() => setFullPreview(true)} className="inline-flex items-center gap-1 rounded-md bg-navy-900 px-2 py-1 text-xs font-medium text-white">
                  <Eye className="h-3.5 w-3.5" aria-hidden /> Preview mode
                </button>
              </div>
            }
          >
            <div className="flex justify-center rounded-xl bg-slate-900 p-3">
              <div className="w-full" style={{ maxWidth: target.dimensions.heightPx > target.dimensions.widthPx ? 260 : '100%' }}>
                <LedDisplay item={previewItem} dimensions={target.dimensions} logoUrl={absoluteMediaUrl(branding.data?.logoUrl)} />
              </div>
            </div>
            <p className="mt-2 text-xs text-slate-500">
              {target.dimensions.widthPx}×{target.dimensions.heightPx} px · aspect {(target.dimensions.widthPx / target.dimensions.heightPx).toFixed(2)}:1 · browser simulation, not a physical screen.
            </p>
            {Number(form.fontSizePx) > target.dimensions.heightPx && text && (
              <p className="mt-1 text-xs font-medium text-amber-700">Font is taller than this panel ({target.dimensions.heightPx}px) and will be scaled down.</p>
            )}
          </Card>

          <Card title="Screens">
            {screens.loading && <LoadingState label="Loading screens…" />}
            {screens.error && <ErrorState error={screens.error} onRetry={screens.reload} />}
            {screens.data && (
              <fieldset>
                <legend className="sr-only">Target screens</legend>
                <ul className="grid gap-2 sm:grid-cols-2">
                  {screens.data.map((s) => (
                    <li key={s._id}>
                      <label className="flex cursor-pointer items-center gap-2 rounded-lg px-3 py-2 text-sm ring-1 ring-slate-200 has-[:checked]:bg-navy-50 has-[:checked]:ring-navy-300">
                        <input
                          type="checkbox"
                          checked={form.targetScreens.includes(s._id)}
                          onChange={() => update({ targetScreens: form.targetScreens.includes(s._id) ? form.targetScreens.filter((x) => x !== s._id) : [...form.targetScreens, s._id] })}
                        />
                        <span className="min-w-0 flex-1 truncate">{s.name}</span>
                        <span className="text-xs text-slate-400">{s.dimensions?.widthPx}×{s.dimensions?.heightPx}</span>
                      </label>
                    </li>
                  ))}
                </ul>
                {err('targetScreens') && <p className="mt-2 text-xs font-medium text-red-600">{err('targetScreens')}</p>}
              </fieldset>
            )}
          </Card>
        </div>

        {/* -------- editor -------- */}
        <div className="space-y-4 xl:order-1 xl:col-span-2">
          <Card title="Content">
            <div className="space-y-3">
              <Field label="Title" htmlFor="st-title" error={err('title')}>
                <TextInput id="st-title" maxLength={150} value={form.title} onChange={set('title')} error={err('title')} placeholder="e.g. Placement drive — Infosys" />
              </Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Category" error={err('category')}>
                  <SelectInput value={form.category} onChange={(e) => { update({ category: e.target.value }); if (e.target.value === 'emergency') applyTemplate('emergency_alert'); }}>
                    {categories.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
                  </SelectInput>
                </Field>
                <Field label="Priority" error={err('priority')}>
                  <SelectInput value={form.category === 'emergency' ? 'emergency' : form.priority} onChange={set('priority')} disabled={form.category === 'emergency'}>
                    {form.category === 'emergency' ? <option value="emergency">Emergency</option> : PRIORITIES.filter((p) => p.value !== 'emergency').map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}
                  </SelectInput>
                </Field>
              </div>
              <Field label="Content type" error={err('contentType')}>
                <div className="grid grid-cols-4 gap-1 rounded-lg bg-slate-100 p-1 text-xs font-medium" role="radiogroup" aria-label="Content type">
                  {[['scrolling_text', 'Scrolling'], ['static_text', 'Static'], ['image', 'Image'], ['video', 'Video']].map(([v, l]) => (
                    <button
                      key={v}
                      type="button"
                      role="radio"
                      aria-checked={form.contentType === v}
                      onClick={() => update({ contentType: v, media: form.media?.kind === v ? form.media : null, animation: v === 'scrolling_text' ? 'scroll_left' : 'none' })}
                      className={`rounded-md px-2 py-1.5 ${form.contentType === v ? 'bg-white text-navy-900 shadow-sm' : 'text-slate-600'}`}
                    >
                      {l}
                    </button>
                  ))}
                </div>
              </Field>

              {isMedia(form.contentType) && (
                <Field label={form.contentType === 'image' ? 'Image (PNG, JPEG, WebP, GIF · max 10 MB)' : 'Video (MP4, WebM · max 50 MB)'} error={err('media')}>
                  {form.media ? (
                    <div className="flex items-center justify-between gap-2 rounded-lg bg-slate-50 px-3 py-2 text-sm ring-1 ring-slate-200">
                      <span className="truncate">{form.media.originalName}</span>
                      <button type="button" onClick={() => update({ media: null })} className="rounded p-1 text-slate-400 hover:text-red-600" aria-label="Remove file">
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                  ) : (
                    <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-dashed border-slate-300 px-3 py-3 text-sm text-slate-600 hover:bg-slate-50">
                      {upload ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <ImagePlus className="h-4 w-4" aria-hidden />}
                      {upload ? `Uploading ${upload.name}… ${upload.progress}%` : 'Choose a file to upload'}
                      <input type="file" className="sr-only" accept={ACCEPT[form.contentType]} onChange={onFile} disabled={Boolean(upload)} />
                    </label>
                  )}
                </Field>
              )}

              <Field label={text ? 'Message shown on the screen' : 'Caption (optional)'} htmlFor="st-text" error={err('text')} hint={`${form.text.length}/1000`}>
                <textarea id="st-text" rows={3} maxLength={1000} value={form.text} onChange={set('text')} className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-navy-500 focus:ring-2 focus:ring-navy-100" />
              </Field>
              <Field label="Notes for the approver (not displayed)" htmlFor="st-desc" error={err('description')}>
                <textarea id="st-desc" rows={2} maxLength={2000} value={form.description} onChange={set('description')} className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-navy-500 focus:ring-2 focus:ring-navy-100" />
              </Field>
            </div>
          </Card>

          <Card title="Look">
            <div className="grid grid-cols-2 gap-3">
              <div className="col-span-2">
                <Field label="Template">
                  <SelectInput value={form.template} onChange={(e) => applyTemplate(e.target.value)}>
                    {TEMPLATE_OPTIONS.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
                  </SelectInput>
                </Field>
              </div>
              <Color label="Text colour" value={form.textColor} onChange={set('textColor')} error={err('textColor')} />
              <Color label="Background" value={form.backgroundColor} onChange={set('backgroundColor')} error={err('backgroundColor')} />
              {text && (
                <>
                  <Field label="Font">
                    <SelectInput value={form.fontFamily} onChange={set('fontFamily')}>
                      {FONT_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                    </SelectInput>
                  </Field>
                  <Field label="Weight">
                    <SelectInput value={form.fontWeight} onChange={set('fontWeight')}>
                      <option value="normal">Normal</option>
                      <option value="bold">Bold</option>
                    </SelectInput>
                  </Field>
                  <div className="col-span-2">
                    <Field label={`Font size: ${form.fontSizePx}px`} error={err('fontSizePx')}>
                      <input type="range" min={8} max={400} value={form.fontSizePx} onChange={set('fontSizePx')} />
                    </Field>
                  </div>
                  {form.contentType === 'static_text' && (
                    <Field label="Alignment">
                      <SelectInput value={form.textAlign} onChange={set('textAlign')}>
                        <option value="left">Left</option>
                        <option value="center">Centre</option>
                        <option value="right">Right</option>
                      </SelectInput>
                    </Field>
                  )}
                  <Field label="Animation">
                    <SelectInput value={form.animation} onChange={set('animation')}>
                      {animOpts.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                    </SelectInput>
                  </Field>
                  {form.contentType === 'scrolling_text' && (
                    <div className="col-span-2">
                      <Field label={`Scroll speed: ${form.scrollSpeed}`}>
                        <input type="range" min={1} max={10} value={form.scrollSpeed} onChange={set('scrollSpeed')} />
                      </Field>
                    </div>
                  )}
                </>
              )}
              {isMedia(form.contentType) && (
                <Field label="Fit">
                  <SelectInput value={form.mediaFit} onChange={set('mediaFit')}>
                    <option value="contain">Fit inside (letterbox)</option>
                    <option value="cover">Fill (crop)</option>
                  </SelectInput>
                </Field>
              )}
              <Field label="Transition">
                <SelectInput value={form.transition} onChange={set('transition')}>
                  {TRANSITION_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                </SelectInput>
              </Field>
              <Field label="Display duration (s)" error={err('durationSeconds')}>
                <TextInput type="number" min={3} max={3600} value={form.durationSeconds} onChange={set('durationSeconds')} error={err('durationSeconds')} />
              </Field>
              <div className="col-span-2 flex flex-wrap items-center gap-3 text-sm">
                <label className="inline-flex items-center gap-2">
                  <input type="checkbox" checked={form.showLogo} onChange={set('showLogo')} disabled={!logoAvailable} />
                  Show college logo
                </label>
                {form.showLogo && (
                  <SelectInput value={form.logoPosition} onChange={set('logoPosition')} className="!w-auto">
                    <option value="left">Left</option>
                    <option value="right">Right</option>
                  </SelectInput>
                )}
                {!logoAvailable && <span className="text-xs text-slate-400">No logo uploaded yet (Screen Monitoring → Branding).</span>}
              </div>
            </div>
          </Card>

          <Card title="Schedule (college time)">
            <div className="grid grid-cols-2 gap-3">
              <Field label="Start" error={err('startAt')}>
                <TextInput type="datetime-local" value={form.startAt} onChange={set('startAt')} error={err('startAt')} />
              </Field>
              <Field label="End" error={err('endAt')}>
                <TextInput type="datetime-local" value={form.endAt} onChange={set('endAt')} error={err('endAt')} />
              </Field>
            </div>
          </Card>

          <div className="flex flex-wrap justify-end gap-2">
            <Button type="submit" variant="secondary" loading={busy === 'save'} disabled={Boolean(busy) || Boolean(upload)}>
              <Save className="h-4 w-4" aria-hidden /> Save draft
            </Button>
            {can(PERM.ANN_SUBMIT) || canEmergency ? (
              <Button type="button" onClick={() => save(true)} loading={busy === 'submit'} disabled={Boolean(busy) || Boolean(upload)}>
                <Send className="h-4 w-4" aria-hidden /> Submit for approval
              </Button>
            ) : null}
          </div>
        </div>
      </form>

      {fullPreview && (
        <div className="fixed inset-0 z-50 flex flex-col bg-black" role="dialog" aria-modal="true" aria-label="Preview mode">
          <div className="flex items-center justify-between gap-2 px-3 py-2 text-xs text-slate-300">
            <span className="rounded bg-violet-600 px-2 py-0.5 font-bold uppercase tracking-wider text-white">Preview mode · simulation</span>
            <span className="hidden sm:inline">{target.name} · {target.dimensions.widthPx}×{target.dimensions.heightPx}</span>
            <button type="button" onClick={() => setFullPreview(false)} className="inline-flex items-center gap-1 rounded bg-white/10 px-2 py-1 text-white">
              <X className="h-4 w-4" aria-hidden /> Close
            </button>
          </div>
          <div className="flex min-h-0 flex-1 items-center justify-center p-2">
            <div className="max-h-full max-w-full" style={{ aspectRatio: `${target.dimensions.widthPx} / ${target.dimensions.heightPx}`, width: target.dimensions.heightPx > target.dimensions.widthPx ? 'auto' : '100%', height: target.dimensions.heightPx > target.dimensions.widthPx ? '100%' : 'auto' }}>
              <DisplayEngine items={[previewItem]} dimensions={target.dimensions} logoUrl={absoluteMediaUrl(branding.data?.logoUrl)} />
            </div>
          </div>
          <p className="flex items-center justify-center gap-1 pb-3 text-[11px] text-slate-500"><Maximize2 className="h-3 w-3" aria-hidden /> What the live display page would show for this item.</p>
        </div>
      )}
    </div>
  );
}
