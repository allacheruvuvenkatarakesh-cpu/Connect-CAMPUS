/**
 * Voice input helpers (pure — unit-tested with `npm test` in frontend/).
 *
 * Two ways to turn speech into text:
 *   browser  Web Speech API (SpeechRecognition / webkitSpeechRecognition). Chrome and Edge on
 *            desktop and Android support English (en-IN) and Telugu (te-IN); recognition is done by
 *            the browser vendor's online service, so it needs internet. Firefox does not support it.
 *            Safari's support varies by version, and Telugu may not be available there.
 *   server   The browser records audio (MediaRecorder) and the backend transcribes it
 *            (POST /api/ai/transcribe → OpenAI speech-to-text). Works in any modern browser with a
 *            microphone, when the server has AI transcription enabled.
 * Both need a secure page (https:// or http://localhost) and the user's microphone permission.
 */

export const SPEECH_LOCALES = Object.freeze({ en: 'en-IN', te: 'te-IN' });
export const speechLocale = (lang) => SPEECH_LOCALES[lang] || SPEECH_LOCALES.en;

/** What this browser can do. `win` is injectable for tests. */
export function detectSpeechSupport(win = globalThis.window) {
  const w = win || {};
  const Recognition = w.SpeechRecognition || w.webkitSpeechRecognition || null;
  const canRecord = Boolean(w.MediaRecorder && w.navigator?.mediaDevices?.getUserMedia);
  return {
    secure: w.isSecureContext !== false,
    browser: Boolean(Recognition),
    recorder: canRecord,
    Recognition,
  };
}

/**
 * Pick the mode: the browser recogniser when available (and not overridden), otherwise server
 * transcription if the server offers it, otherwise none.
 */
export function chooseMode(support, { serverTranscription = false, preferServer = false } = {}) {
  if (!support.secure) return 'none';
  if (support.browser && !(preferServer && serverTranscription && support.recorder)) return 'browser';
  if (serverTranscription && support.recorder) return 'server';
  return 'none';
}

/** The reason voice input is unavailable, in plain words (or null). */
export function unsupportedReason(support, serverTranscription) {
  if (!support.secure) return 'Voice input needs a secure page (https:// or http://localhost).';
  if (!support.browser && !(serverTranscription && support.recorder)) {
    return 'This browser has no speech recognition (use Chrome or Edge), and server speech recognition is not enabled. Please type the text.';
  }
  return null;
}

const ERRORS = {
  'not-allowed': 'Microphone permission was blocked. Allow the microphone for this site in the browser settings, then try again.',
  'service-not-allowed': 'Speech recognition is not allowed in this browser or page.',
  'audio-capture': 'No microphone was found. Connect a microphone and try again.',
  'no-speech': 'No speech was heard. Tap the microphone and speak clearly.',
  network: 'Speech recognition needs an internet connection.',
  'language-not-supported': 'This browser cannot recognise the selected language. Try “Use server recognition” or type the text.',
  aborted: 'Recording stopped.',
  NotAllowedError: 'Microphone permission was blocked. Allow the microphone for this site in the browser settings, then try again.',
  NotFoundError: 'No microphone was found. Connect a microphone and try again.',
  NotReadableError: 'The microphone is being used by another app.',
  SecurityError: 'Voice input needs a secure page (https:// or http://localhost).',
};
export const speechErrorMessage = (code) => ERRORS[code] || 'Voice input failed. Please try again or type the text.';

/** A recording format the browser can produce and the server accepts. */
export function pickRecorderMime(MediaRecorderImpl = globalThis.MediaRecorder) {
  const options = ['audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus', 'audio/mp4', 'audio/wav'];
  if (!MediaRecorderImpl?.isTypeSupported) return '';
  return options.find((m) => MediaRecorderImpl.isTypeSupported(m)) || '';
}

/** Append recognised speech to what is already typed (with one space, no doubled punctuation). */
export function appendTranscript(existing, addition) {
  const a = String(existing || '').trimEnd();
  const b = String(addition || '').trim();
  if (!b) return a;
  if (!a) return b;
  return `${a} ${b}`;
}

/** Final text from a SpeechRecognition result list (only results marked final). */
export function finalTranscript(results) {
  let out = '';
  for (let i = 0; i < results.length; i += 1) {
    if (results[i].isFinal) out = appendTranscript(out, results[i][0]?.transcript);
  }
  return out;
}

export function interimTranscript(results) {
  let out = '';
  for (let i = 0; i < results.length; i += 1) {
    if (!results[i].isFinal) out = appendTranscript(out, results[i][0]?.transcript);
  }
  return out;
}
