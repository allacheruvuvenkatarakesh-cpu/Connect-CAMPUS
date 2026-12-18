import { z } from 'zod';
import { ANNOUNCEMENT_CATEGORIES } from '../../config/constants.js';
import { parseDateInput, toZonedInputValue } from '../../utils/datetime.js';
import { ApiError } from '../../utils/ApiError.js';
import { sanitizeLine, sanitizeText } from '../../utils/sanitize.js';

/**
 * AI POLICY — pure rules around the language model (no network, no database; unit-tested).
 *
 * The model is treated as an UNTRUSTED text source:
 *   - its JSON is parsed defensively and validated with zod; anything unusable → AI_INVALID_RESPONSE
 *   - all text is sanitised (no HTML, no control characters, no markdown) and length-limited
 *   - it may not choose "emergency" priority/category (emergencies have their own authorised flow)
 *   - the FACT GUARD lists every time, date, number or venue in its output that the user never
 *     wrote, so a human must check it before submitting
 *   - an expiry is only suggested when the user's text actually mentions when it happens
 * Nothing here ever saves, approves or publishes anything.
 */

/** An ApiError (so the global error handler formats it) that also knows whether a retry may help. */
export class AiError extends ApiError {
  constructor(status, code, message, { retryable = false, details, retryAfter } = {}) {
    super(status, code, message, details);
    this.name = 'AiError';
    this.status = status;
    this.retryable = retryable;
    this.retryAfter = retryAfter;
  }
}

export const AI_LANGUAGES = Object.freeze(['en', 'te']);
export const LANGUAGE_NAMES = Object.freeze({ en: 'English', te: 'Telugu' });
// The assistant may suggest every category except "emergency".
export const AI_CATEGORIES = Object.freeze(ANNOUNCEMENT_CATEGORIES.filter((c) => c !== 'emergency'));
export const AI_PRIORITIES = Object.freeze(['low', 'normal', 'high']);
export const LIMITS = Object.freeze({ title: 150, description: 2000, displayText: 1000, audience: 120, question: 200, questions: 6 });

// ------------------------------------------------------------------ text hygiene

const TELUGU_DIGITS = /[\u0C66-\u0C6F]/g;
export const toAsciiDigits = (s) => String(s || '').replace(TELUGU_DIGITS, (d) => String(d.charCodeAt(0) - 0x0c66));

/** Remove markdown decoration the model sometimes adds, then the normal sanitiser. */
function stripMarkdown(s) {
  return String(s || '')
    .replace(/```[a-z]*\n?/gi, '')
    .replace(/\*\*(.+?)\*\*/g, '$1')
    .replace(/__(.+?)__/g, '$1')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/^\s*[-*]\s+/gm, '• ');
}

function cut(s, max) {
  if (s.length <= max) return s;
  const slice = s.slice(0, max);
  const space = slice.lastIndexOf(' ');
  return (space > max * 0.6 ? slice.slice(0, space) : slice).trim();
}

export const cleanText = (s, max) => cut(sanitizeText(stripMarkdown(s)) || '', max);
export const cleanLine = (s, max) => cut(sanitizeLine(stripMarkdown(s)) || '', max);

/** Parse the model's JSON even if it is wrapped in a code fence or prose. */
export function extractJson(raw) {
  if (raw && typeof raw === 'object') return raw;
  const text = String(raw || '').trim();
  const candidates = [text, text.replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '')];
  const first = text.indexOf('{');
  const last = text.lastIndexOf('}');
  if (first !== -1 && last > first) candidates.push(text.slice(first, last + 1));
  for (const c of candidates) {
    try {
      const v = JSON.parse(c);
      if (v && typeof v === 'object' && !Array.isArray(v)) return v;
    } catch {
      // try the next candidate
    }
  }
  throw new AiError(502, 'AI_INVALID_RESPONSE', 'The AI service returned an unreadable answer', { retryable: true });
}

// ------------------------------------------------------------------ schemas (lenient in, strict out)

const str = z.union([z.string(), z.number()]).transform(String);
const versionIn = z.object({ title: str.optional().default(''), description: str.optional().default(''), displayText: str.optional().default('') }).passthrough();

export const generatedSchema = z
  .object({
    versions: z.object({ en: versionIn.optional(), te: versionIn.optional() }).passthrough(),
    category: str.optional().nullable(),
    departmentCode: str.optional().nullable(),
    audience: str.optional().nullable(),
    priority: str.optional().nullable(),
    suggestedEndAt: str.optional().nullable(),
    expiryReason: str.optional().nullable(),
    missingInformation: z.array(str).optional().default([]),
  })
  .passthrough();

export const versionSchema = z.object({ title: str.optional().default(''), description: str.optional().default(''), displayText: str.optional().default('') }).passthrough();
export const summarySchema = z.object({ summary: str }).passthrough();
export const reviewSchema = z.object({ issues: z.array(z.object({ field: str.optional(), message: str })).optional().default([]) }).passthrough();

export function parseWith(schema, data) {
  const r = schema.safeParse(data);
  if (!r.success) {
    throw new AiError(502, 'AI_INVALID_RESPONSE', 'The AI service returned an answer in an unexpected format', {
      retryable: true,
      details: r.error.issues.slice(0, 5).map((i) => ({ field: i.path.join('.'), message: i.message })),
    });
  }
  return r.data;
}

export function cleanVersion(v) {
  return {
    title: cleanLine(v?.title, LIMITS.title),
    description: cleanText(v?.description, LIMITS.description),
    displayText: cleanText(v?.displayText || v?.description, LIMITS.displayText),
  };
}

// ------------------------------------------------------------------ facts the model must not invent

const MONTHS = '(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)';
const FACT_PATTERNS = [
  { kind: 'time', re: /\b\d{1,2}(?:[:.]\d{2})\s*(?:a\.?m\.?|p\.?m\.?)?|\b\d{1,2}\s*(?:a\.?m\.?|p\.?m\.?)(?![a-z])/gi },
  { kind: 'date', re: new RegExp(`\\b\\d{1,2}(?:st|nd|rd|th)?\\s+${MONTHS}\\b(?:,?\\s+\\d{4})?|\\b${MONTHS}\\s+\\d{1,2}(?:st|nd|rd|th)?\\b(?:,?\\s+\\d{4})?`, 'gi') },
  { kind: 'date', re: /\b\d{1,2}[/\-.]\d{1,2}(?:[/\-.]\d{2,4})?\b/g },
  { kind: 'venue', re: /\b(?:room|hall|block|lab|laboratory|class ?room|seminar hall|floor)\s*(?:no\.?|number|#)?\s*[A-Z]?-?\d+[A-Z]?\b/gi },
  { kind: 'number', re: /\b\d{2,}\b/g },
];
const norm = (s) => toAsciiDigits(s).toLowerCase().replace(/[\s,.]+/g, '').replace(/(\d)(st|nd|rd|th)/g, '$1');

/** Dates the model may legitimately write: today / tomorrow / day after, resolved by the server. */
export function derivedDateTokens(now, timeZone) {
  const out = [];
  for (let i = 0; i <= 2; i += 1) {
    const d = new Date(now.getTime() + i * 86_400_000);
    const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone, day: 'numeric', month: 'long', year: 'numeric' }).formatToParts(d).map((x) => [x.type, x.value]));
    const mm = String(new Intl.DateTimeFormat('en-GB', { timeZone, month: '2-digit' }).format(d));
    const dd = p.day.padStart(2, '0');
    out.push(`${p.day} ${p.month} ${p.year}`, `${p.day} ${p.month}`, `${p.month} ${p.day}`, `${p.month} ${p.day} ${p.year}`, `${dd}/${mm}/${p.year}`, `${dd}-${mm}-${p.year}`, `${p.day}/${Number(mm)}/${p.year}`, `${dd}.${mm}.${p.year}`, p.year);
  }
  return out;
}

/**
 * Facts (times, dates, venues, numbers) that appear in `output` but in none of `sources`.
 * Returns [{ kind, value }] — shown to the user as "check these", never silently trusted.
 */
export function unsupportedFacts(sources, output, { allow = [] } = {}) {
  const pool = norm([...sources, ...allow].join(' '));
  const found = [];
  const seen = new Set();
  const text = toAsciiDigits(output);
  for (const { kind, re } of FACT_PATTERNS) {
    for (const m of text.matchAll(re)) {
      const value = m[0].trim();
      const key = norm(value);
      if (!key || seen.has(key) || pool.includes(key)) continue;
      // a number inside an already-flagged time/date/venue is not reported twice
      if (kind === 'number' && found.some((f) => norm(f.value).includes(key))) continue;
      seen.add(key);
      found.push({ kind, value });
    }
  }
  return found;
}

// When does the user's text say something happens? (English + common Telugu words)
const TIME_CUES = [
  /\b(today|tonight|tomorrow|day after tomorrow|this (?:week|weekend|month)|next (?:week|month|monday|tuesday|wednesday|thursday|friday|saturday|sunday))\b/i,
  /\b(on|from|till|until|by)\s+(monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/i,
  /\b(monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/i,
  new RegExp(`\\b\\d{1,2}(?:st|nd|rd|th)?\\s+${MONTHS}\\b|\\b${MONTHS}\\s+\\d{1,2}\\b`, 'i'),
  /\b\d{1,2}[/\-.]\d{1,2}(?:[/\-.]\d{2,4})?\b/,
  /(ఈరోజు|ఈ రోజు|నేడు|రేపు|ఎల్లుండి|సోమవారం|మంగళవారం|బుధవారం|గురువారం|శుక్రవారం|శనివారం|ఆదివారం|వచ్చే వారం)/,
];
export const hasTimeCue = (text) => TIME_CUES.some((re) => re.test(toAsciiDigits(text)));

/** Keep a suggested expiry only if it is grounded in the user's text and sensible. */
export function resolveSuggestedEnd(value, { instruction, now, timeZone }) {
  if (!value) return { endAt: null, note: null };
  if (!hasTimeCue(instruction)) return { endAt: null, note: 'No expiry suggested: your text does not say when this happens.' };
  const d = parseDateInput(String(value).slice(0, 16), timeZone);
  if (!d) return { endAt: null, note: 'The suggested expiry was not a valid date and was ignored.' };
  if (d <= now) return { endAt: null, note: 'The suggested expiry was in the past and was ignored.' };
  if (d - now > 366 * 86_400_000) return { endAt: null, note: 'The suggested expiry was more than a year away and was ignored.' };
  return { endAt: toZonedInputValue(d, timeZone), note: null };
}

/** Match the model's department to a REAL department (or one named in the user's text). */
export function resolveDepartment(code, departments, instruction = '') {
  const byCode = new Map(departments.map((d) => [String(d.code).toUpperCase(), d]));
  const c = String(code || '').toUpperCase().trim();
  if (c && byCode.has(c)) return byCode.get(c);
  const words = new Set(toAsciiDigits(instruction).toUpperCase().match(/[A-Z0-9&_-]{2,20}/g) || []);
  for (const d of departments) if (words.has(String(d.code).toUpperCase())) return d;
  return null;
}

/** Turn the model's (validated) generation into a safe draft + the checks the user must see. */
export function normalizeGeneration(raw, { instruction, inputLanguage, departments, now, timeZone }) {
  const g = parseWith(generatedSchema, raw);
  const warnings = [];
  const versions = {};
  for (const lang of AI_LANGUAGES) if (g.versions?.[lang]) versions[lang] = cleanVersion(g.versions[lang]);
  if (!versions[inputLanguage]?.title || !versions[inputLanguage]?.displayText) {
    throw new AiError(502, 'AI_INVALID_RESPONSE', `The AI service did not return a ${LANGUAGE_NAMES[inputLanguage]} announcement`, { retryable: true });
  }

  let category = String(g.category || '').toLowerCase().trim();
  if (category === 'emergency') {
    warnings.push({ kind: 'policy', field: 'category', message: 'This sounds like an emergency. Use Emergency alerts — they need authorisation and override the screens.' });
  }
  if (!AI_CATEGORIES.includes(category)) category = 'general';

  let priority = String(g.priority || '').toLowerCase().trim();
  if (priority === 'emergency' || priority === 'urgent' || priority === 'critical') priority = 'high';
  if (!AI_PRIORITIES.includes(priority)) priority = 'normal';

  const dept = resolveDepartment(g.departmentCode, departments, instruction);
  const expiry = resolveSuggestedEnd(g.suggestedEndAt, { instruction, now, timeZone });
  if (expiry.note) warnings.push({ kind: 'expiry', field: 'endAt', message: expiry.note });

  const missingInformation = (g.missingInformation || []).map((q) => cleanLine(q, LIMITS.question)).filter(Boolean).slice(0, LIMITS.questions);

  // Fact guard on every language version.
  const allow = derivedDateTokens(now, timeZone);
  for (const [lang, v] of Object.entries(versions)) {
    for (const f of unsupportedFacts([instruction], `${v.title}\n${v.description}\n${v.displayText}`, { allow })) {
      warnings.push({ kind: 'unverified_fact', field: `versions.${lang}`, language: lang, value: f.value, message: `"${f.value}" (${f.kind}) is not in your original text — check it or remove it.` });
    }
  }
  return {
    versions,
    draft: {
      category,
      priority,
      departmentId: dept ? String(dept._id) : null,
      departmentCode: dept ? dept.code : null,
      audience: cleanLine(g.audience, LIMITS.audience) || null,
      suggestedEndAt: expiry.endAt,
      expiryReason: expiry.endAt ? cleanLine(g.expiryReason, 200) || null : null,
    },
    missingInformation,
    warnings,
  };
}

// ------------------------------------------------------------------ translation fidelity

/** Tokens that must survive translation unchanged: numbers, times, codes like CSE / B.Tech, emails, links. */
export function protectedTokens(text) {
  const t = toAsciiDigits(text);
  const tokens = new Set();
  for (const m of t.matchAll(/\b\d+(?:[:./-]\d+)*\b/g)) tokens.add(m[0]);
  for (const m of t.matchAll(/\b[A-Z][A-Za-z]*(?:[.&][A-Za-z]+)+\b|\b[A-Z]{2,}[0-9]*\b/g)) tokens.add(m[0]);
  for (const m of t.matchAll(/[\w.+-]+@[\w-]+\.[\w.]+|https?:\/\/\S+/g)) tokens.add(m[0]);
  return [...tokens];
}

export function missingInTranslation(source, target) {
  const tgt = toAsciiDigits(target);
  return protectedTokens(source).filter((tok) => !tgt.includes(tok));
}

const TELUGU_LETTER = /(?=\p{Script=Telugu})\p{L}/gu;
const LETTER = /[\p{L}]/gu;
/** Share of letters that are Telugu script (0..1). */
export function teluguShare(text) {
  const letters = (String(text).match(LETTER) || []).length;
  if (!letters) return 0;
  return (String(text).match(TELUGU_LETTER) || []).length / letters;
}

export function translationWarnings(source, target, to) {
  const warnings = [];
  const src = `${source.title}\n${source.description}\n${source.displayText}`;
  const tgt = `${target.title}\n${target.description}\n${target.displayText}`;
  for (const tok of missingInTranslation(src, tgt)) {
    warnings.push({ kind: 'preservation', field: `versions.${to}`, language: to, value: tok, message: `"${tok}" from the original is missing in the ${LANGUAGE_NAMES[to]} version.` });
  }
  const share = teluguShare(tgt);
  if (to === 'te' && share < 0.3) warnings.push({ kind: 'script', field: `versions.te`, language: 'te', message: 'The Telugu version is mostly not in Telugu script — check the translation.' });
  if (to === 'en' && share > 0) warnings.push({ kind: 'script', field: `versions.en`, language: 'en', message: 'The English version still contains Telugu text.' });
  return warnings;
}

// ------------------------------------------------------------------ deterministic validation (works without any AI key)

const PLACEHOLDER = /\[(?:[^\]]{0,30})\]|\{\{[^}]*\}\}|\bTBD\b|\bTBA\b|\bXX+\b|<[^>]*>|_{3,}|\binsert\b/i;

/**
 * Checks before saving/submitting an (AI-assisted) announcement.
 * @returns {{ ok: boolean, issues: Array<{ severity: 'error'|'warning', field: string, message: string }> }}
 */
export function validateDraft(d, { now = new Date(), timeZone = 'Asia/Kolkata' } = {}) {
  const issues = [];
  const err = (field, message) => issues.push({ severity: 'error', field, message });
  const warn = (field, message) => issues.push({ severity: 'warning', field, message });
  const title = String(d.title || '').trim();
  const text = String(d.displayText || '').trim();
  const description = String(d.description || '').trim();

  if (title.length < 3) err('title', 'Title must be at least 3 characters');
  if (title.length > LIMITS.title) err('title', `Title must be at most ${LIMITS.title} characters`);
  if (!text) err('displayText', 'The message shown on the screens is empty');
  if (text.length > LIMITS.displayText) err('displayText', `The screen message must be at most ${LIMITS.displayText} characters`);
  else if (text.length > 280) warn('displayText', 'Long for an LED screen — consider "Summarize for LED"');
  if (!description) warn('description', 'There is no full description');
  for (const [field, value] of [['title', title], ['description', description], ['displayText', text]]) {
    const m = PLACEHOLDER.exec(value);
    if (m) err(field, `Replace the placeholder "${m[0]}" with the real information (or remove it)`);
  }
  if (d.category === 'emergency') err('category', 'Emergencies must be created as Emergency alerts');
  if (d.priority === 'emergency') err('priority', 'Emergency priority is only for Emergency alerts');

  const start = d.startAt ? parseDateInput(String(d.startAt), timeZone) : null;
  const end = d.endAt ? parseDateInput(String(d.endAt), timeZone) : null;
  if (d.startAt && !start) err('startAt', 'Invalid start date/time');
  if (d.endAt && !end) err('endAt', 'Invalid end date/time');
  if (end && end <= now) err('endAt', 'End time must be in the future');
  if (start && end && end <= start) err('endAt', 'End time must be after the start time');
  if (!d.endAt) warn('endAt', 'No end date yet — required before submitting for approval');

  const versions = d.languageVersions || {};
  if (versions.en?.title && versions.te?.title) {
    for (const w of translationWarnings(versions.en, versions.te, 'te')) warn(w.field, w.message);
  } else if (versions.te?.title) {
    if (teluguShare(`${versions.te.title} ${versions.te.description}`) < 0.3) warn('versions.te', 'The Telugu version is mostly not in Telugu script');
  }
  if (d.generatedByAI && d.originalText) {
    const allow = derivedDateTokens(now, timeZone);
    for (const lang of Object.keys(versions)) {
      const v = versions[lang] || {};
      for (const f of unsupportedFacts([d.originalText], `${v.title || ''}\n${v.description || ''}\n${v.displayText || ''}`, { allow })) {
        warn(`versions.${lang}`, `"${f.value}" (${f.kind}) is not in the original text — confirm it is correct`);
      }
    }
  }
  return { ok: !issues.some((i) => i.severity === 'error'), issues };
}

// ------------------------------------------------------------------ audio (speech-to-text uploads)

/** Detect the audio container from its bytes (the browser's Content-Type is not trusted). */
export function sniffAudio(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 12) return null;
  if (buf[0] === 0x1a && buf[1] === 0x45 && buf[2] === 0xdf && buf[3] === 0xa3) return { mime: 'audio/webm', ext: 'webm' };
  if (buf.toString('ascii', 0, 4) === 'OggS') return { mime: 'audio/ogg', ext: 'ogg' };
  if (buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WAVE') return { mime: 'audio/wav', ext: 'wav' };
  if (buf.toString('ascii', 4, 8) === 'ftyp') return { mime: 'audio/mp4', ext: 'm4a' };
  if (buf.toString('ascii', 0, 3) === 'ID3' || (buf[0] === 0xff && (buf[1] & 0xe0) === 0xe0)) return { mime: 'audio/mpeg', ext: 'mp3' };
  return null;
}
