import { env } from '../../config/env.js';
import {
  AiError,
  LANGUAGE_NAMES,
  cleanText,
  cleanVersion,
  derivedDateTokens,
  normalizeGeneration,
  parseWith,
  reviewSchema,
  sniffAudio,
  summarySchema,
  translationWarnings,
  unsupportedFacts,
  validateDraft,
  versionSchema,
} from './aiPolicy.js';
import { IMPROVE_GOALS, PROMPT_VERSION, generationPrompt, improvePrompt, reviewPrompt, summaryPrompt, translationPrompt } from './prompts.js';
import { createProvider, requireProvider } from './providers.js';

/**
 * AI ANNOUNCEMENT ASSISTANT — writing help for authorised staff (Phase 7).
 * It only RETURNS suggestions. It never creates, saves, submits, approves or publishes an
 * announcement: the user edits the result in the AI editor and saves it as a normal draft, and the
 * Phase 3–6 workflow (approval by the Principal, publishing by an LED Operator) applies unchanged.
 */

let provider = createProvider(env.ai);
/** Replace the provider (tests, or after changing configuration). */
export function setAiProvider(p) {
  provider = p;
}
export function getAiProvider() {
  return provider;
}

const meta = (p, r) => ({ provider: p.name, model: r.model || p.model, promptVersion: PROMPT_VERSION, latencyMs: r.latencyMs ?? 0, mock: Boolean(p.mock), usage: r.usage || null });

function nowLabel(now, timeZone) {
  return new Intl.DateTimeFormat('en-IN', { timeZone, weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' }).format(now);
}

function assertInput(text, field) {
  if (String(text || '').length > env.ai.maxInputChars) {
    throw new AiError(400, 'VALIDATION_ERROR', `Text is too long for the assistant (max ${env.ai.maxInputChars} characters)`, { details: [{ field, message: 'Too long' }] });
  }
}

export function aiStatus() {
  const p = provider;
  return {
    enabled: Boolean(p && p.isConfigured()),
    provider: p ? p.name : 'disabled',
    model: p ? p.model : null,
    mock: Boolean(p?.mock),
    transcription: Boolean(p && p.isConfigured() && env.ai.transcriptionEnabled),
    languages: [
      { code: 'en', name: 'English', speechLocale: 'en-IN' },
      { code: 'te', name: 'Telugu (తెలుగు)', speechLocale: 'te-IN' },
    ],
    limits: { maxInputChars: env.ai.maxInputChars, perMinute: env.ai.rateLimitPerMinute, perDay: env.ai.rateLimitPerDay, maxAudioBytes: env.ai.maxAudioBytes },
    promptVersion: PROMPT_VERSION,
    reason: !p ? 'AI_PROVIDER=disabled' : p.isConfigured() ? null : 'OPENAI_API_KEY is not set',
  };
}

/** Instruction ("Tomorrow CSE second-year students have an internal examination.") → bilingual draft. */
export async function generateAnnouncement({ instruction, inputLanguage = 'en' }, { departments = [], now = new Date(), timeZone = env.collegeTimezone } = {}) {
  assertInput(instruction, 'instruction');
  const p = requireProvider(provider);
  const prompt = generationPrompt({ instruction, inputLanguage, departments, nowLabel: nowLabel(now, timeZone), timeZone });
  const r = await p.chatJson(prompt);
  let out;
  try {
    out = normalizeGeneration(r.data, { instruction, inputLanguage, departments, now, timeZone });
  } catch (err) {
    if (!(err instanceof AiError) || !err.retryable) throw err;
    // One more try when the content was unusable (wrong shape / missing language).
    const again = await p.chatJson(prompt);
    out = normalizeGeneration(again.data, { instruction, inputLanguage, departments, now, timeZone });
  }
  // The other language is a translation: check it kept every number/code.
  const other = inputLanguage === 'en' ? 'te' : 'en';
  if (out.versions[other]) out.warnings.push(...translationWarnings(out.versions[inputLanguage], out.versions[other], other));
  return { ...out, originalText: instruction, inputLanguage, meta: meta(p, r) };
}

/** Faithful translation between English and Telugu; returns warnings for anything not preserved. */
export async function translateAnnouncement({ title, description = '', displayText = '', from, to }) {
  if (from === to) throw new AiError(400, 'VALIDATION_ERROR', 'Choose two different languages');
  assertInput(`${title}${description}${displayText}`, 'description');
  const p = requireProvider(provider);
  const source = cleanVersion({ title, description, displayText });
  const r = await p.chatJson(translationPrompt({ version: source, from, to }));
  const version = cleanVersion(parseWith(versionSchema, r.data));
  if (!version.title || !version.displayText) throw new AiError(502, 'AI_INVALID_RESPONSE', `The AI service did not return a ${LANGUAGE_NAMES[to]} translation`);
  return { version, language: to, warnings: translationWarnings(source, version, to), meta: meta(p, r) };
}

export async function improveAnnouncement({ title, description = '', displayText = '', language, goal = 'clearer', note = '', originalText = '' }, { now = new Date(), timeZone = env.collegeTimezone } = {}) {
  if (!IMPROVE_GOALS.includes(goal)) throw new AiError(400, 'VALIDATION_ERROR', 'Unknown improvement');
  assertInput(`${title}${description}${displayText}${note}`, 'description');
  const p = requireProvider(provider);
  const before = cleanVersion({ title, description, displayText });
  const r = await p.chatJson(improvePrompt({ version: before, language, goal, note: cleanText(note, 200) }));
  const version = cleanVersion(parseWith(versionSchema, r.data));
  if (!version.title || !version.displayText) throw new AiError(502, 'AI_INVALID_RESPONSE', 'The AI service returned an empty improvement');
  const sources = [`${before.title}\n${before.description}\n${before.displayText}`, originalText];
  const warnings = unsupportedFacts(sources, `${version.title}\n${version.description}\n${version.displayText}`, { allow: derivedDateTokens(now, timeZone) }).map((f) => ({
    kind: 'unverified_fact',
    field: `versions.${language}`,
    language,
    value: f.value,
    message: `"${f.value}" (${f.kind}) was added by the assistant — check it or remove it.`,
  }));
  return { version, language, warnings, meta: meta(p, r) };
}

export async function summarizeAnnouncement({ text, language, maxChars = 160 }) {
  assertInput(text, 'text');
  const p = requireProvider(provider);
  const r = await p.chatJson(summaryPrompt({ text: cleanText(text, env.ai.maxInputChars), language, maxChars }));
  const summary = cleanText(parseWith(summarySchema, r.data).summary, Math.min(maxChars, 1000));
  if (!summary) throw new AiError(502, 'AI_INVALID_RESPONSE', 'The AI service returned an empty summary');
  const warnings = unsupportedFacts([text], summary).map((f) => ({ kind: 'unverified_fact', field: 'displayText', value: f.value, message: `"${f.value}" is not in the text — check it.` }));
  return { summary, language, warnings, meta: meta(p, r) };
}

/**
 * Checks before saving/submitting. The deterministic checks always run (no key needed);
 * with useAi=true and both language versions present, the model also compares them.
 */
export async function validateAnnouncement(draft, { useAi = false, now = new Date(), timeZone = env.collegeTimezone } = {}) {
  const result = validateDraft(draft, { now, timeZone });
  const en = draft.languageVersions?.en;
  const te = draft.languageVersions?.te;
  if (!useAi || !en?.title || !te?.title) return { ...result, aiReviewed: false };
  const p = requireProvider(provider);
  const r = await p.chatJson(reviewPrompt({ en: cleanVersion(en), te: cleanVersion(te) }));
  const review = parseWith(reviewSchema, r.data);
  const extra = review.issues.slice(0, 10).map((i) => ({ severity: 'warning', field: cleanText(i.field, 40) || 'versions.te', message: `AI check: ${cleanText(i.message, 300)}` }));
  return { ok: result.ok, issues: [...result.issues, ...extra], aiReviewed: true, meta: meta(p, r) };
}

export async function transcribeSpeech({ buffer, language }) {
  const p = requireProvider(provider);
  if (!env.ai.transcriptionEnabled) throw new AiError(503, 'AI_NOT_CONFIGURED', 'Server speech recognition is turned off (AI_TRANSCRIPTION_ENABLED=false). Use the browser microphone or type the text.');
  if (!buffer?.length) throw new AiError(400, 'VALIDATION_ERROR', 'No audio received');
  if (buffer.length > env.ai.maxAudioBytes) throw new AiError(413, 'FILE_TOO_LARGE', 'The recording is too long. Keep it under about two minutes.');
  const kind = sniffAudio(buffer);
  if (!kind) throw new AiError(415, 'UNSUPPORTED_MEDIA', 'Unsupported audio format (use WebM, Ogg, MP4/M4A, WAV or MP3)');
  const r = await p.transcribe({ buffer, ...kind, language });
  return { text: cleanText(r.text, env.ai.maxInputChars), language, meta: meta(p, r) };
}
