import { AlertTriangle, ArrowLeft, CheckCircle2, Languages, ListChecks, Loader2, RefreshCw, Save, Send, Sparkles, Wand2 } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { aiApi, announcementsApi, referenceApi, screensApi } from '../../api/endpoints.js';
import { EMPTY_VERSION, IMPROVE_GOALS, LANGUAGE_LABELS, PRIMARY_OPTIONS, activeLangs, composeDisplayText, fromSavedAnnouncement, mapServerField, screensForDepartment, toAnnouncementBody, validateEditor } from '../../ai/editorModel.js';
import VoiceInput from '../../components/ai/VoiceInput.jsx';
import LedPreview from '../../components/announcements/LedPreview.jsx';
import { Card } from '../../components/ui/Card.jsx';
import { Button, Field, Notice, SelectInput, TextInput, inputCls } from '../../components/ui/Form.jsx';
import { ErrorState, LoadingState } from '../../components/ui/States.jsx';
import { useToast } from '../../components/ui/ToastContext.js';
import { useApi } from '../../hooks/useApi.js';
import { CATEGORIES, PRIORITIES } from '../../utils/announcementMeta.js';
import { COLLEGE_TZ, collegeInputFromNow, toCollegeInput } from '../../utils/datetime.js';

/*
 * AI ANNOUNCEMENT EDITOR — /announcements/ai  (new)  and  /announcements/ai?id=<id>  (edit a draft)
 * 1. Type or speak an instruction (English or Telugu) → the server's AI drafts EN + TE text.
 * 2. The person edits both versions, translates / improves / shortens with AI help, picks details.
 * 3. Save as a DRAFT, or confirm the review and Submit for Approval. The Principal still approves
 *    and an operator still publishes — the AI never saves, approves or publishes anything itself.
 */

const AI_CATEGORIES = CATEGORIES.filter((c) => c.value !== 'emergency');
const textareaCls = `${inputCls} border-slate-200 focus:border-navy-500 focus:ring-navy-100`;
const DEFAULTS = {
  instruction: '',
  inputLanguage: 'en',
  inputMode: 'text',
  versions: { en: { ...EMPTY_VERSION }, te: { ...EMPTY_VERSION } },
  primaryLanguage: 'both',
  category: 'general',
  priority: 'normal',
  departmentId: '',
  audience: '',
  displayType: 'scrolling_text',
  targetScreens: [],
  startAt: '',
  endAt: '',
  textColor: '#FFD400',
  backgroundColor: '#000000',
  fontSizePx: 40,
  durationSeconds: 30,
  scrollSpeed: 5,
  originalText: '',
  generatedByAI: false,
  reviewConfirmed: false,
  generation: null,
  generationSaved: false,
};

const msgs = (list) => (list || []).map((w) => (typeof w === 'string' ? w : w?.message)).filter(Boolean);
const SEVERITY_CLS = { error: 'text-red-700', warning: 'text-amber-800', info: 'text-slate-600' };

function Tabs({ value, onChange, items }) {
  return (
    <div className="inline-flex rounded-lg bg-slate-100 p-1" role="tablist" aria-label="Language view">
      {items.map((i) => (
        <button
          key={i.value}
          type="button"
          role="tab"
          aria-selected={value === i.value}
          onClick={() => onChange(i.value)}
          className={`rounded-md px-3 py-1.5 text-xs font-medium transition sm:text-sm ${value === i.value ? 'bg-white text-navy-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'}`}
        >
          {i.label}
        </button>
      ))}
    </div>
  );
}

export default function AiAnnouncementEditorPage() {
  const [params] = useSearchParams();
  const editId = params.get('id');
  const navigate = useNavigate();
  const toast = useToast();

  const status = useApi((opts) => aiApi.status(opts), []);
  const screens = useApi((opts) => screensApi.list({ assignable: 'true', limit: 100 }, opts), []);
  const departments = useApi((opts) => referenceApi.departments(opts), []);
  const existing = useApi((opts) => (editId ? announcementsApi.get(editId, opts) : Promise.resolve({ data: null })), [editId]);

  const [s, setS] = useState(null);
  const [tab, setTab] = useState('en');
  const [busy, setBusy] = useState(''); // generate | translate-en | improve-te | ... | save | submit | check
  const [aiError, setAiError] = useState('');
  const [formError, setFormError] = useState('');
  const [errors, setErrors] = useState({});
  const [missing, setMissing] = useState([]);
  const [warnings, setWarnings] = useState({ general: [], en: [], te: [] });
  const [goal, setGoal] = useState('clearer');
  const [checks, setChecks] = useState(null);
  const [aiCompare, setAiCompare] = useState(false);

  useEffect(() => {
    if (s) return;
    if (editId && existing.data) {
      const restored = fromSavedAnnouncement(existing.data);
      const a = existing.data;
      setS({
        ...DEFAULTS,
        ...restored,
        instruction: restored.originalText,
        category: a.category === 'emergency' ? 'general' : a.category,
        priority: a.priority === 'emergency' ? 'high' : a.priority,
        displayType: a.contentType === 'static_text' ? 'static_text' : 'scrolling_text',
        targetScreens: (a.targetScreens || []).map((x) => x._id || x),
        startAt: toCollegeInput(a.startAt, a.timezone || COLLEGE_TZ),
        endAt: toCollegeInput(a.endAt, a.timezone || COLLEGE_TZ),
        ...(a.displaySettings ? {
          textColor: a.displaySettings.textColor || DEFAULTS.textColor,
          backgroundColor: a.displaySettings.backgroundColor || DEFAULTS.backgroundColor,
          fontSizePx: a.displaySettings.fontSizePx || DEFAULTS.fontSizePx,
          durationSeconds: a.displaySettings.durationSeconds || DEFAULTS.durationSeconds,
          scrollSpeed: a.displaySettings.scrollSpeed || DEFAULTS.scrollSpeed,
        } : {}),
      });
      setMissing(restored.generation?.missingInformation || []);
      setTab(restored.primaryLanguage === 'te' ? 'te' : 'en');
    } else if (!editId) {
      setS({ ...DEFAULTS, startAt: collegeInputFromNow(1) });
    }
  }, [editId, existing.data, s]);

  const ai = status.data;
  const aiReady = Boolean(ai?.enabled);
  const langs = s ? activeLangs(s.primaryLanguage) : ['en'];

  const previewItem = useMemo(() => {
    if (!s) return null;
    return {
      title: s.versions.en.title || s.versions.te.title,
      contentType: s.displayType,
      content: { text: composeDisplayText(s.versions, s.primaryLanguage) || 'Your message appears here' },
      displaySettings: { textColor: s.textColor, backgroundColor: s.backgroundColor, fontSizePx: Number(s.fontSizePx), durationSeconds: Number(s.durationSeconds), scrollSpeed: Number(s.scrollSpeed), animation: s.displayType === 'scrolling_text' ? 'scroll_left' : 'none' },
    };
  }, [s]);

  const selectedScreens = useMemo(() => (screens.data || []).filter((x) => s?.targetScreens.includes(x._id)), [screens.data, s?.targetScreens]);

  if (existing.loading || status.loading || (editId && !s && !existing.error)) return <LoadingState label="Loading AI editor…" />;
  if (existing.error) return <ErrorState error={existing.error} onRetry={existing.reload} />;
  if (editId && existing.data && !existing.data.actions?.canEdit) {
    return (
      <div className="space-y-4">
        <Notice type="error">This announcement is {existing.data.status} and can no longer be edited.</Notice>
        <Link to={`/announcements/${editId}`} className="text-sm font-medium text-navy-700 hover:underline">Back to announcement</Link>
      </div>
    );
  }
  if (!s) return <LoadingState />;

  // ---------------------------------------------------------------- state helpers
  const patch = (p) => setS((cur) => ({ ...cur, ...p }));
  /** Any change to the text needs a fresh human review. */
  const patchContent = (p) => setS((cur) => ({ ...cur, ...p, reviewConfirmed: false }));
  const setVersion = (lang, key, value) => {
    setS((cur) => ({ ...cur, reviewConfirmed: false, versions: { ...cur.versions, [lang]: { ...cur.versions[lang], [key]: value } } }));
    setErrors((e) => ({ ...e, [`${lang}.${key}`]: undefined, displayText: undefined, review: undefined }));
    setChecks(null);
  };
  const field = (key) => (e) => {
    patchContent({ [key]: e.target.value });
    setErrors((er) => ({ ...er, [key]: undefined }));
  };
  const markAi = (meta, extra = {}) =>
    setS((cur) => ({
      ...cur,
      generatedByAI: true,
      reviewConfirmed: false,
      generationSaved: false,
      generation: {
        provider: meta?.provider || cur.generation?.provider || 'ai',
        model: meta?.model || cur.generation?.model || '',
        promptVersion: meta?.promptVersion || cur.generation?.promptVersion || '',
        warnings: extra.warnings ?? cur.generation?.warnings ?? [],
        missingInformation: extra.missingInformation ?? cur.generation?.missingInformation ?? [],
      },
    }));

  const runAi = async (key, fn) => {
    setAiError('');
    setBusy(key);
    try {
      await fn();
    } catch (err) {
      const retry = err.code === 'RATE_LIMITED' || err.code === 'AI_PROVIDER_RATE_LIMITED' ? ' Wait a minute and try again.' : '';
      setAiError(`${err.message || 'The AI assistant failed.'}${retry} Your text has not been changed.`);
    } finally {
      setBusy('');
    }
  };

  // ---------------------------------------------------------------- AI actions
  const hasText = !Object.values(s.versions).every((v) => !v.title && !v.description && !v.displayText);

  const generate = () =>
    runAi('generate', async () => {
      if (hasText && !window.confirm('Replace the current English and Telugu text with a new AI draft?')) return;
      const { data } = await aiApi.generate({ instruction: s.instruction.trim(), inputLanguage: s.inputLanguage, inputMode: s.inputMode });
      const d = data.draft || {};
      const deptScreens = screensForDepartment(screens.data, d.departmentId);
      const all = data.warnings || [];
      setWarnings({
        general: msgs(all.filter((w) => !w.language)),
        en: msgs(all.filter((w) => w.language === 'en')),
        te: msgs(all.filter((w) => w.language === 'te')),
      });
      setMissing(data.missingInformation || []);
      setS((cur) => ({
        ...cur,
        versions: { en: { ...EMPTY_VERSION, ...data.versions.en }, te: { ...EMPTY_VERSION, ...data.versions.te } },
        originalText: data.originalText,
        category: AI_CATEGORIES.some((c) => c.value === d.category) ? d.category : cur.category,
        priority: d.priority || cur.priority,
        departmentId: d.departmentId || cur.departmentId,
        audience: d.audience || '',
        targetScreens: cur.targetScreens.length || !deptScreens.length ? cur.targetScreens : deptScreens,
        endAt: d.suggestedEndAt || cur.endAt,
      }));
      markAi(data.meta, { warnings: msgs(data.warnings), missingInformation: data.missingInformation || [] });
      setTab((cur) => (cur === 'side' ? 'side' : s.inputLanguage === 'te' ? 'te' : 'en'));
      setChecks(null);
      toast.success(data.meta?.mock ? 'MOCK draft created (no real AI). Review every word.' : 'Draft generated. Review both languages before saving.');
    });

  const translateInto = (to) =>
    runAi(`translate-${to}`, async () => {
      const from = to === 'te' ? 'en' : 'te';
      const src = s.versions[from];
      const target = s.versions[to];
      if (!src.title && !src.displayText) throw new Error(`Write the ${LANGUAGE_LABELS[from]} version first.`);
      if ((target.title || target.displayText) && !window.confirm(`Replace the ${LANGUAGE_LABELS[to]} text with a new translation?`)) return;
      const { data } = await aiApi.translate({ title: src.title || '', description: src.description || '', displayText: src.displayText || '', from, to });
      setS((cur) => ({ ...cur, versions: { ...cur.versions, [to]: { ...EMPTY_VERSION, ...data.version } } }));
      setWarnings((w) => ({ ...w, [to]: msgs(data.warnings) }));
      markAi(data.meta);
      setTab(to);
      toast.success('Translation added — check names, dates and numbers before saving.');
    });

  const improve = (lang) =>
    runAi(`improve-${lang}`, async () => {
      const v = s.versions[lang];
      if (!v.title && !v.displayText) throw new Error('There is no text to improve yet.');
      const { data } = await aiApi.improve({ ...v, language: lang, goal, originalText: s.originalText || '' });
      setS((cur) => ({ ...cur, versions: { ...cur.versions, [lang]: { ...EMPTY_VERSION, ...data.version } } }));
      setWarnings((w) => ({ ...w, [lang]: msgs(data.warnings) }));
      markAi(data.meta);
    });

  const summarize = (lang) =>
    runAi(`summarize-${lang}`, async () => {
      const v = s.versions[lang];
      const text = [v.title, v.description].filter(Boolean).join('. ');
      if (text.length < 5) throw new Error('Write a title or description first.');
      const { data } = await aiApi.summarize({ text, language: lang, maxChars: s.primaryLanguage === 'both' ? 120 : 160 });
      setVersion(lang, 'displayText', data.summary);
      if (data.warnings?.length) setWarnings((w) => ({ ...w, [lang]: msgs(data.warnings) }));
      markAi(data.meta);
    });

  const runChecks = () =>
    runAi('check', async () => {
      const body = toAnnouncementBody(s);
      const { data } = await aiApi.validate({
        title: body.title,
        description: body.description,
        displayText: body.content.text,
        category: body.category,
        priority: body.priority,
        startAt: body.startAt,
        endAt: body.endAt,
        originalText: body.originalText,
        generatedByAI: Boolean(s.generatedByAI),
        languageVersions: Object.fromEntries(langs.map((l) => [l, s.versions[l]])),
        useAi: aiCompare && aiReady && langs.length === 2,
      });
      setChecks(data);
    });

  // ---------------------------------------------------------------- save / submit
  const save = async (andSubmit) => {
    setFormError('');
    const errs = validateEditor(s, { forSubmit: andSubmit, nowInput: toCollegeInput(new Date()) });
    setErrors(errs);
    if (Object.keys(errs).length) {
      setFormError(errs.review && Object.keys(errs).length === 1 ? errs.review : 'Please correct the highlighted fields.');
      return;
    }
    setBusy(andSubmit ? 'submit' : 'save');
    let saved = null;
    try {
      const body = toAnnouncementBody(s);
      saved = editId ? (await announcementsApi.update(editId, body)).data : (await announcementsApi.create(body)).data;
      patch({ generationSaved: true });
      if (andSubmit) {
        await announcementsApi.submit(saved._id);
        toast.success('Submitted for approval. The Principal reviews it before anything is shown on screens.');
      } else {
        toast.success('Draft saved. It is not visible on any screen.');
      }
      navigate(`/announcements/${saved._id}`, { replace: true });
    } catch (err) {
      const mapped = {};
      for (const d of err.details || []) if (d?.field) mapped[mapServerField(d.field)] = d.message;
      setErrors(mapped);
      if (saved && andSubmit) {
        toast.error('Draft saved, but it could not be submitted yet.');
        if (!editId) navigate(`/announcements/ai?id=${saved._id}`, { replace: true });
      }
      setFormError(err.message || 'Something went wrong');
    } finally {
      setBusy('');
    }
  };

  const toggleScreen = (sid) => {
    patch({ targetScreens: s.targetScreens.includes(sid) ? s.targetScreens.filter((x) => x !== sid) : [...s.targetScreens, sid] });
    setErrors((e) => ({ ...e, targetScreens: undefined }));
  };
  const chooseDepartment = (e) => {
    const departmentId = e.target.value;
    const ids = screensForDepartment(screens.data, departmentId);
    patch({ departmentId, ...(ids.length ? { targetScreens: ids } : {}) });
  };

  const anyBusy = Boolean(busy);
  const tabItems = [
    { value: 'en', label: 'English' },
    { value: 'te', label: 'తెలుగు' },
    { value: 'side', label: 'Side by side' },
  ];

  // ---------------------------------------------------------------- version editor
  const VersionEditor = (lang) => {
    const v = s.versions[lang];
    const other = lang === 'en' ? 'te' : 'en';
    const e = (k) => errors[`${lang}.${k}`];
    const shown = langs.includes(lang);
    return (
      <div key={lang} className="space-y-3" lang={lang}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-slate-800">
            {LANGUAGE_LABELS[lang]}
            {!shown && <span className="ml-2 text-xs font-normal text-slate-500">(not shown on screens with “{PRIMARY_OPTIONS.find((o) => o.value === s.primaryLanguage)?.label}”)</span>}
          </h3>
          {aiReady && (
            <div className="flex flex-wrap gap-1.5">
              <Button type="button" variant="secondary" className="!px-2.5 !py-1.5 text-xs" loading={busy === `translate-${lang}`} disabled={anyBusy} onClick={() => translateInto(lang)}>
                <Languages className="h-3.5 w-3.5" aria-hidden /> From {other === 'en' ? 'English' : 'Telugu'}
              </Button>
              <Button type="button" variant="secondary" className="!px-2.5 !py-1.5 text-xs" loading={busy === `improve-${lang}`} disabled={anyBusy} onClick={() => improve(lang)}>
                <Wand2 className="h-3.5 w-3.5" aria-hidden /> Improve
              </Button>
            </div>
          )}
        </div>
        <Field label="Title" htmlFor={`v-${lang}-title`} error={e('title')} hint={`${v.title.length}/150`}>
          <TextInput id={`v-${lang}-title`} maxLength={150} value={v.title} onChange={(ev) => setVersion(lang, 'title', ev.target.value)} error={e('title')} />
        </Field>
        <Field label="Description (for approvers and the notice board)" htmlFor={`v-${lang}-desc`} error={e('description')} hint={`${v.description.length}/2000`}>
          <textarea id={`v-${lang}-desc`} rows={4} maxLength={2000} value={v.description} onChange={(ev) => setVersion(lang, 'description', ev.target.value)} className={textareaCls} />
        </Field>
        <Field label="LED screen message" htmlFor={`v-${lang}-led`} error={e('displayText')} hint={`${v.displayText.length} characters — short messages read best on LED panels`}>
          <textarea id={`v-${lang}-led`} rows={2} maxLength={1000} value={v.displayText} onChange={(ev) => setVersion(lang, 'displayText', ev.target.value)} className={`${textareaCls} font-medium`} />
        </Field>
        {aiReady && (
          <button type="button" onClick={() => summarize(lang)} disabled={anyBusy} className="inline-flex items-center gap-1 text-xs font-medium text-navy-700 hover:underline disabled:opacity-50">
            {busy === `summarize-${lang}` ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> : <Sparkles className="h-3.5 w-3.5" aria-hidden />} Shorten into an LED message
          </button>
        )}
        {warnings[lang]?.length > 0 && (
          <ul className="space-y-1 rounded-lg bg-amber-50 p-2.5 text-xs text-amber-900 ring-1 ring-amber-200" aria-label={`${LANGUAGE_LABELS[lang]} warnings`}>
            {warnings[lang].map((w) => (
              <li key={w} className="flex gap-1.5"><AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden /> {w}</li>
            ))}
          </ul>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-4 pb-24 md:pb-0">
      <Link to={editId ? `/announcements/${editId}` : '/announcements'} className="inline-flex items-center gap-1 text-sm font-medium text-navy-700 hover:underline">
        <ArrowLeft className="h-4 w-4" aria-hidden /> {editId ? 'Back to announcement' : 'All announcements'}
      </Link>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-xl font-bold text-slate-900 sm:text-2xl">
            <Sparkles className="h-6 w-6 text-violet-600" aria-hidden /> {editId ? 'Edit with AI assistant' : 'Create with AI'}
          </h1>
          <p className="mt-1 text-sm text-slate-600">Type or speak what you want to announce. The assistant drafts English and Telugu text; you review, edit and submit it. It never publishes anything.</p>
        </div>
        {ai && (
          <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium ring-1 ${aiReady ? (ai.mock ? 'bg-amber-50 text-amber-800 ring-amber-200' : 'bg-emerald-50 text-emerald-800 ring-emerald-200') : 'bg-slate-100 text-slate-600 ring-slate-200'}`}>
            <span className={`h-2 w-2 rounded-full ${aiReady ? (ai.mock ? 'bg-amber-500' : 'bg-emerald-500') : 'bg-slate-400'}`} aria-hidden />
            {aiReady ? (ai.mock ? 'MOCK AI (testing only)' : `AI ready · ${ai.model}`) : 'AI unavailable'}
          </span>
        )}
      </div>

      {status.error && <Notice type="error">Could not check the AI assistant: {status.error.message}</Notice>}
      {ai && !aiReady && (
        <Notice type="error">
          The AI assistant is not configured on the server{ai.reason ? ` (${ai.reason})` : ''}. You can still write both language versions by hand and submit them normally.
        </Notice>
      )}
      {ai?.mock && <Notice type="error">The server uses the MOCK provider: text is produced by simple rules, not a real AI model, and Telugu is placeholder text. Do not submit mock output.</Notice>}
      <Notice type="error" onClose={aiError ? () => setAiError('') : undefined}>{aiError}</Notice>
      <Notice type="error" onClose={formError ? () => setFormError('') : undefined}>{formError}</Notice>

      <div className="grid gap-4 lg:grid-cols-5">
        <div className="space-y-4 lg:col-span-3">
          {/* STEP 1 — instruction */}
          <Card title="1 · Describe the announcement">
            <div className="space-y-3">
              <div className="flex flex-wrap items-end gap-3">
                <Field label="I am writing / speaking in" htmlFor="ai-lang">
                  <SelectInput id="ai-lang" value={s.inputLanguage} onChange={(e) => patch({ inputLanguage: e.target.value })} className="!w-44">
                    <option value="en">English</option>
                    <option value="te">తెలుగు (Telugu)</option>
                  </SelectInput>
                </Field>
                <VoiceInput
                  language={s.inputLanguage}
                  serverTranscription={Boolean(ai?.transcription)}
                  disabled={anyBusy}
                  onText={(text) => setS((cur) => ({ ...cur, inputMode: 'voice', instruction: `${cur.instruction ? `${cur.instruction.trimEnd()} ` : ''}${text}`.slice(0, ai?.limits?.maxInputChars || 2000) }))}
                />
              </div>
              <Field label="Original text" htmlFor="ai-instr" hint={`${s.instruction.length}/${ai?.limits?.maxInputChars || 2000} — include every fact you know (date, time, venue). The assistant will not invent missing details.`}>
                <textarea
                  id="ai-instr"
                  rows={4}
                  maxLength={ai?.limits?.maxInputChars || 2000}
                  value={s.instruction}
                  onChange={(e) => patch({ instruction: e.target.value })}
                  placeholder="e.g. Tomorrow CSE second-year students have an internal examination at 10 AM in Block A."
                  className={textareaCls}
                  lang={s.inputLanguage}
                />
              </Field>
              <div className="flex flex-wrap items-center gap-2">
                <Button type="button" onClick={generate} loading={busy === 'generate'} disabled={!aiReady || anyBusy || s.instruction.trim().length < 5}>
                  {hasText ? <RefreshCw className="h-4 w-4" aria-hidden /> : <Sparkles className="h-4 w-4" aria-hidden />} {hasText ? 'Regenerate' : 'Generate announcement'}
                </Button>
                {busy === 'generate' && <span className="text-xs text-slate-500" aria-live="polite">Drafting English and Telugu…</span>}
              </div>
            </div>
            {(missing.length > 0 || warnings.general.length > 0) && (
              <div className="mt-4 space-y-2">
                {missing.length > 0 && (
                  <div className="rounded-lg bg-sky-50 p-3 text-sm text-sky-900 ring-1 ring-sky-200">
                    <p className="font-medium">Missing information — add it to your text and regenerate, or edit the draft:</p>
                    <ul className="mt-1 list-disc space-y-0.5 pl-5">{missing.map((q) => <li key={q}>{q}</li>)}</ul>
                  </div>
                )}
                {warnings.general.length > 0 && (
                  <ul className="space-y-1 rounded-lg bg-amber-50 p-3 text-xs text-amber-900 ring-1 ring-amber-200">
                    {warnings.general.map((w) => <li key={w} className="flex gap-1.5"><AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden /> {w}</li>)}
                  </ul>
                )}
              </div>
            )}
          </Card>

          {/* STEP 2 — review both languages */}
          <Card title="2 · Review and edit the text" action={<Tabs value={tab} onChange={setTab} items={tabItems} />}>
            {errors.displayText && <p className="mb-2 text-xs font-medium text-red-600" role="alert">{errors.displayText}</p>}
            {aiReady && (
              <div className="mb-3 flex flex-wrap items-center gap-2 text-xs text-slate-600">
                <label htmlFor="ai-goal">Improve:</label>
                <select id="ai-goal" value={goal} onChange={(e) => setGoal(e.target.value)} className="rounded-md border border-slate-200 bg-white px-2 py-1 text-xs">
                  {IMPROVE_GOALS.map((g) => <option key={g.value} value={g.value}>{g.label}</option>)}
                </select>
              </div>
            )}
            {tab === 'side' ? (
              <div className="grid gap-5 md:grid-cols-2">{VersionEditor('en')}{VersionEditor('te')}</div>
            ) : (
              VersionEditor(tab)
            )}
          </Card>

          {/* STEP 3 — details */}
          <Card title="3 · Details">
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Category" htmlFor="ai-cat">
                <SelectInput id="ai-cat" value={s.category} onChange={field('category')}>
                  {AI_CATEGORIES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
                </SelectInput>
              </Field>
              <Field label="Priority" htmlFor="ai-pri" hint="Emergency alerts use the Emergency page, not the AI assistant.">
                <SelectInput id="ai-pri" value={s.priority} onChange={field('priority')}>
                  {PRIORITIES.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}
                </SelectInput>
              </Field>
              <Field label="Show on screens in" htmlFor="ai-primary">
                <SelectInput id="ai-primary" value={s.primaryLanguage} onChange={field('primaryLanguage')}>
                  {PRIMARY_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                </SelectInput>
              </Field>
              <Field label="Target department" htmlFor="ai-dept" hint="Selects that department’s LED screens.">
                <SelectInput id="ai-dept" value={s.departmentId} onChange={chooseDepartment}>
                  <option value="">— Choose —</option>
                  {(departments.data || []).map((d) => <option key={d._id} value={d._id}>{d.code} — {d.name}</option>)}
                </SelectInput>
              </Field>
              {s.audience && (
                <p className="text-xs text-slate-600 sm:col-span-2">Audience suggested by the assistant: <span className="font-medium text-slate-800">{s.audience}</span></p>
              )}
              <Field label="Start (college time)" htmlFor="ai-start" error={errors.startAt}>
                <TextInput id="ai-start" type="datetime-local" value={s.startAt} onChange={field('startAt')} error={errors.startAt} />
              </Field>
              <Field label="End / expiry (college time)" htmlFor="ai-end" error={errors.endAt} hint={s.endAt ? undefined : 'Not set — required before submitting.'}>
                <TextInput id="ai-end" type="datetime-local" value={s.endAt} onChange={field('endAt')} error={errors.endAt} />
              </Field>
              <Field label="Display style" htmlFor="ai-type">
                <SelectInput id="ai-type" value={s.displayType} onChange={field('displayType')}>
                  <option value="scrolling_text">Scrolling text</option>
                  <option value="static_text">Static text</option>
                </SelectInput>
              </Field>
            </div>
            <fieldset className="mt-4">
              <legend className="text-sm font-medium text-slate-700">LED screens</legend>
              {errors.targetScreens && <p className="mt-1 text-xs font-medium text-red-600" role="alert">{errors.targetScreens}</p>}
              {screens.loading ? (
                <p className="mt-2 text-xs text-slate-500">Loading screens…</p>
              ) : (screens.data || []).length === 0 ? (
                <p className="mt-2 text-xs text-slate-500">No screens are available to you.</p>
              ) : (
                <div className="mt-2 grid gap-2 sm:grid-cols-2">
                  {(screens.data || []).map((sc) => (
                    <label key={sc._id} className={`flex cursor-pointer items-center gap-2 rounded-lg px-3 py-2 text-sm ring-1 ${s.targetScreens.includes(sc._id) ? 'bg-navy-50 ring-navy-300' : 'bg-white ring-slate-200'}`}>
                      <input type="checkbox" checked={s.targetScreens.includes(sc._id)} onChange={() => toggleScreen(sc._id)} className="rounded border-slate-300" />
                      <span className="truncate">{sc.name}</span>
                      <span className="ml-auto text-[11px] text-slate-400">{(sc.departments || []).map((d) => d.code).join(', ')}</span>
                    </label>
                  ))}
                </div>
              )}
            </fieldset>
          </Card>
        </div>

        {/* RIGHT — preview, checks, review, actions */}
        <div className="space-y-4 lg:col-span-2">
          <div className="lg:sticky lg:top-4 lg:space-y-4">
            <Card title="Preview before submission">
              {previewItem && <LedPreview item={previewItem} screens={selectedScreens} />}
              <p className="mt-2 text-[11px] text-slate-500">Telugu glyphs are drawn with the device’s fonts; check the real panel during publishing.</p>
            </Card>

            <Card
              title="Checks"
              action={
                <Button type="button" variant="secondary" className="!px-2.5 !py-1.5 text-xs" loading={busy === 'check'} disabled={anyBusy} onClick={runChecks}>
                  <ListChecks className="h-3.5 w-3.5" aria-hidden /> Run checks
                </Button>
              }
            >
              {aiReady && langs.length === 2 && (
                <label className="mb-2 flex items-center gap-2 text-xs text-slate-600">
                  <input type="checkbox" checked={aiCompare} onChange={(e) => setAiCompare(e.target.checked)} className="rounded border-slate-300" />
                  Also ask the AI to compare English and Telugu
                </label>
              )}
              {!checks ? (
                <p className="text-xs text-slate-500">Finds placeholders, missing dates, facts that are not in your original text, and English/Telugu differences.</p>
              ) : checks.issues.length === 0 ? (
                <p className="flex items-center gap-1.5 text-sm text-emerald-700"><CheckCircle2 className="h-4 w-4" aria-hidden /> No problems found.</p>
              ) : (
                <ul className="space-y-1.5 text-xs">
                  {checks.issues.map((i, n) => (
                    <li key={`${i.field}-${n}`} className={SEVERITY_CLS[i.severity] || 'text-slate-700'}>
                      <span className="font-semibold uppercase">{i.severity}</span> · {i.message}
                    </li>
                  ))}
                </ul>
              )}
            </Card>

            <Card>
              {s.generatedByAI ? (
                <label className={`flex items-start gap-2.5 rounded-lg p-3 text-sm ring-1 ${errors.review ? 'bg-red-50 ring-red-300' : 'bg-violet-50 ring-violet-200'}`}>
                  <input
                    type="checkbox"
                    checked={s.reviewConfirmed}
                    onChange={(e) => { patch({ reviewConfirmed: e.target.checked }); setErrors((er) => ({ ...er, review: undefined })); }}
                    className="mt-0.5 rounded border-slate-300"
                  />
                  <span>
                    I have read the AI-generated text{langs.length === 2 ? ' and the translation' : ''} and confirm that names, dates, times, venues and numbers are correct.
                    <span className="mt-1 block text-xs text-slate-500">Editing any text clears this confirmation.</span>
                  </span>
                </label>
              ) : (
                <p className="text-xs text-slate-500">Written by hand — no AI review needed.</p>
              )}
              <div className="mt-3 grid gap-2 sm:grid-cols-2">
                <Button type="button" variant="secondary" onClick={() => save(false)} loading={busy === 'save'} disabled={anyBusy}>
                  <Save className="h-4 w-4" aria-hidden /> Save draft
                </Button>
                <Button type="button" onClick={() => save(true)} loading={busy === 'submit'} disabled={anyBusy}>
                  <Send className="h-4 w-4" aria-hidden /> Submit for approval
                </Button>
              </div>
              <p className="mt-2 text-[11px] text-slate-500">Submitting sends it to the Principal. Only approved announcements can be published to LED screens, by an authorised operator.</p>
            </Card>
          </div>
        </div>
      </div>
    </div>
  );
}
