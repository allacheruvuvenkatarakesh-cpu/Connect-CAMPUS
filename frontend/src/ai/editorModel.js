/**
 * AI announcement editor — pure state helpers (unit-tested with `npm test`).
 * The editor keeps an English and a Telugu version; these helpers turn that into the normal
 * Announcement API body, so the Phase 3–6 rules (validation, screen permissions, approval,
 * publishing) apply unchanged. Nothing here talks to the network.
 */

export const LANGS = ['en', 'te'];
export const LANGUAGE_LABELS = { en: 'English', te: 'తెలుగు (Telugu)' };
export const PRIMARY_OPTIONS = [
  { value: 'en', label: 'English only' },
  { value: 'te', label: 'Telugu only' },
  { value: 'both', label: 'English + Telugu' },
];
export const IMPROVE_GOALS = [
  { value: 'clearer', label: 'Make clearer' },
  { value: 'formal', label: 'More formal' },
  { value: 'shorter', label: 'Shorter' },
  { value: 'friendly', label: 'Friendlier' },
  { value: 'grammar', label: 'Fix grammar' },
];

export const EMPTY_VERSION = Object.freeze({ title: '', description: '', displayText: '' });
const LIMITS = { title: 150, description: 2000, displayText: 1000 };
export const BOTH_SEPARATOR = '  •  ';

export const isBlank = (v) => !v || (!v.title?.trim() && !v.description?.trim() && !v.displayText?.trim());

/** The languages actually shown, from the primary-language choice. */
export const activeLangs = (primary) => (primary === 'both' ? ['en', 'te'] : [primary === 'te' ? 'te' : 'en']);

/** Text for the LED panel: one language, or both joined by a separator. */
export function composeDisplayText(versions, primary) {
  const parts = activeLangs(primary)
    .map((l) => (versions[l]?.displayText || '').trim())
    .filter(Boolean);
  return parts.join(BOTH_SEPARATOR).slice(0, LIMITS.displayText);
}

/** Title and description of the announcement record (what approvers see first). */
export function composeTitleDescription(versions, primary) {
  const langs = activeLangs(primary);
  const main = versions[langs[0]] || EMPTY_VERSION;
  const title = (main.title || versions.en?.title || versions.te?.title || '').trim();
  const description = langs
    .map((l) => (versions[l]?.description || '').trim())
    .filter(Boolean)
    .join('\n\n')
    .slice(0, LIMITS.description);
  return { title, description };
}

const clean = (v) => ({ title: (v.title || '').trim(), description: (v.description || '').trim(), displayText: (v.displayText || '').trim() });

/** Editor state → POST/PUT /api/announcements body. */
export function toAnnouncementBody(s) {
  const { title, description } = composeTitleDescription(s.versions, s.primaryLanguage);
  const body = {
    title,
    description,
    category: s.category,
    priority: s.priority,
    contentType: s.displayType,
    content: { text: composeDisplayText(s.versions, s.primaryLanguage) },
    targetScreens: s.targetScreens,
    startAt: s.startAt || null,
    endAt: s.endAt || null,
    displaySettings: {
      textColor: s.textColor,
      backgroundColor: s.backgroundColor,
      fontSizePx: Number(s.fontSizePx),
      durationSeconds: Number(s.durationSeconds),
      scrollSpeed: Number(s.scrollSpeed),
      animation: s.displayType === 'scrolling_text' ? 'scroll_left' : 'none',
    },
    originalText: (s.originalText || '').trim(),
    primaryLanguage: s.primaryLanguage,
    languageVersions: {
      en: isBlank(s.versions.en) ? null : clean(s.versions.en),
      te: isBlank(s.versions.te) ? null : clean(s.versions.te),
    },
  };
  if (s.generatedByAI) {
    body.generatedByAI = true;
    body.aiReviewConfirmed = Boolean(s.reviewConfirmed);
    if (s.generation && !s.generationSaved) {
      body.aiGeneration = {
        provider: s.generation.provider,
        model: s.generation.model,
        promptVersion: s.generation.promptVersion,
        inputMode: s.inputMode,
        inputLanguage: s.inputLanguage,
        warnings: (s.generation.warnings || []).slice(0, 30).map((w) => String(w).slice(0, 300)),
        missingInformation: (s.generation.missingInformation || []).slice(0, 10).map((q) => String(q).slice(0, 200)),
      };
    }
  }
  return body;
}

/** Client checks before saving (the server re-checks everything). */
export function validateEditor(s, { forSubmit, nowInput }) {
  const e = {};
  const langs = activeLangs(s.primaryLanguage);
  for (const l of langs) {
    const v = s.versions[l] || EMPTY_VERSION;
    if ((v.title || '').trim().length < 3) e[`${l}.title`] = 'Title must be at least 3 characters';
    if ((v.title || '').length > LIMITS.title) e[`${l}.title`] = `At most ${LIMITS.title} characters`;
    if (!(v.displayText || '').trim()) e[`${l}.displayText`] = 'The LED message is required';
    if ((v.description || '').length > LIMITS.description) e[`${l}.description`] = `At most ${LIMITS.description} characters`;
  }
  const combined = langs.map((l) => (s.versions[l]?.displayText || '').trim()).filter(Boolean).join(BOTH_SEPARATOR);
  if (combined.length > LIMITS.displayText) e.displayText = `The combined LED message is ${combined.length} characters (max ${LIMITS.displayText}). Shorten it.`;
  if (s.startAt && s.endAt && s.endAt <= s.startAt) e.endAt = 'End must be after start';
  if (forSubmit) {
    if (!s.targetScreens.length) e.targetScreens = 'Choose at least one LED screen';
    if (!s.startAt) e.startAt = 'Start date and time are required to submit';
    if (!s.endAt) e.endAt = e.endAt || 'End date and time are required to submit';
    else if (nowInput && s.endAt <= nowInput) e.endAt = 'End time must be in the future';
    if (s.generatedByAI && !s.reviewConfirmed) e.review = 'Confirm that you reviewed the AI text and translations';
  }
  return e;
}

/** Screens that belong to a department (screens come with populated departments). */
export function screensForDepartment(screens, departmentId) {
  if (!departmentId) return [];
  return (screens || []).filter((sc) => (sc.departments || []).some((d) => String(d?._id ?? d) === String(departmentId))).map((sc) => sc._id);
}

/** Saved announcement → editor state fragment (edit mode). */
export function fromSavedAnnouncement(a) {
  const lv = a.languageVersions || {};
  const v = (x) => (x ? { title: x.title || '', description: x.description || '', displayText: x.text || '' } : { ...EMPTY_VERSION });
  const versions = { en: v(lv.en), te: v(lv.te) };
  const primary = a.primaryLanguage || 'en';
  if (isBlank(versions.en) && isBlank(versions.te)) {
    // Saved before Phase 7 (or by the normal form): start from its single text.
    versions[primary === 'te' ? 'te' : 'en'] = { title: a.title || '', description: a.description || '', displayText: a.content?.text || '' };
  }
  const m = a.aiGenerationMetadata || null;
  return {
    versions,
    primaryLanguage: primary,
    originalText: a.originalText || '',
    generatedByAI: Boolean(a.generatedByAI),
    reviewConfirmed: Boolean(m?.humanVerifiedAt),
    generation: m ? { provider: m.provider, model: m.model, promptVersion: m.promptVersion, warnings: m.warnings || [], missingInformation: m.missingInformation || [] } : null,
    generationSaved: true,
    inputMode: m?.inputMode || 'text',
    inputLanguage: m?.inputLanguage || 'en',
  };
}

/** Map server field errors (e.g. languageVersions.te.title) to editor keys. */
export function mapServerField(field) {
  const m = /^languageVersions\.(en|te)\.(title|description|displayText)$/.exec(field || '');
  if (m) return `${m[1]}.${m[2]}`;
  if (field === 'content.text') return 'displayText';
  if (field === 'aiReview') return 'review';
  return (field || '').split('.')[0];
}
