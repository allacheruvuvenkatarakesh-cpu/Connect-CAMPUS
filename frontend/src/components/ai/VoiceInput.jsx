import { Loader2, Mic, MicOff, Square } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { aiApi } from '../../api/endpoints.js';
import { chooseMode, detectSpeechSupport, finalTranscript, interimTranscript, pickRecorderMime, speechErrorMessage, speechLocale, unsupportedReason } from '../../ai/speech.js';

const MAX_SECONDS = 60;

/**
 * Microphone button for English / Telugu speech → editable text.
 * Uses the browser's speech recognition when it exists (Chrome/Edge), otherwise records audio
 * and asks the server to transcribe it (only when the server has AI transcription enabled).
 * The recognised text is handed to `onText`; the user edits it before anything else happens.
 */
export default function VoiceInput({ language = 'en', onText, serverTranscription = false, disabled = false, compact = false }) {
  const support = useMemo(() => detectSpeechSupport(typeof window === 'undefined' ? undefined : window), []);
  const [preferServer, setPreferServer] = useState(false);
  const mode = chooseMode(support, { serverTranscription, preferServer });
  const [state, setState] = useState('idle'); // idle | listening | processing | error
  const [message, setMessage] = useState('');
  const [interim, setInterim] = useState('');
  const [seconds, setSeconds] = useState(0);
  const recRef = useRef(null);
  const mediaRef = useRef(null);
  const timerRef = useRef(null);
  const onTextRef = useRef(onText);
  onTextRef.current = onText;

  const stopTimer = () => {
    clearInterval(timerRef.current);
    timerRef.current = null;
  };

  useEffect(
    () => () => {
      stopTimer();
      try { recRef.current?.abort(); } catch { /* already stopped */ }
      mediaRef.current?.stream?.getTracks().forEach((t) => t.stop());
    },
    [],
  );

  const fail = (code) => {
    stopTimer();
    setInterim('');
    setState('error');
    setMessage(speechErrorMessage(code));
  };

  const startTimer = (stop) => {
    setSeconds(0);
    timerRef.current = setInterval(() => {
      setSeconds((s) => {
        if (s + 1 >= MAX_SECONDS) stop();
        return s + 1;
      });
    }, 1000);
  };

  // ---- browser speech recognition
  const startBrowser = () => {
    const rec = new support.Recognition();
    recRef.current = rec;
    rec.lang = speechLocale(language);
    rec.interimResults = true;
    rec.continuous = true;
    rec.maxAlternatives = 1;
    let finalText = '';
    let failed = false;
    rec.onresult = (e) => {
      finalText = finalTranscript(e.results);
      setInterim(interimTranscript(e.results));
    };
    rec.onerror = (e) => {
      if (e.error === 'aborted') return;
      failed = true;
      fail(e.error);
    };
    rec.onend = () => {
      stopTimer();
      setInterim('');
      recRef.current = null;
      if (failed) return;
      if (finalText) {
        onTextRef.current?.(finalText, { mode: 'browser', language });
        setState('idle');
        setMessage('Text added. Check and edit it before generating.');
      } else {
        fail('no-speech');
      }
    };
    try {
      rec.start();
      setState('listening');
      setMessage('');
      startTimer(() => rec.stop());
    } catch (e) {
      fail(e?.name || 'unknown');
    }
  };

  // ---- record + server transcription
  const startServer = async () => {
    let stream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch (e) {
      fail(e?.name || 'NotAllowedError');
      return;
    }
    const mime = pickRecorderMime(window.MediaRecorder);
    const recorder = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream);
    const chunks = [];
    mediaRef.current = { recorder, stream };
    recorder.ondataavailable = (e) => e.data?.size && chunks.push(e.data);
    recorder.onstop = async () => {
      stopTimer();
      stream.getTracks().forEach((t) => t.stop());
      mediaRef.current = null;
      const blob = new Blob(chunks, { type: (recorder.mimeType || mime || 'audio/webm').split(';')[0] });
      if (!blob.size) return fail('no-speech');
      setState('processing');
      try {
        const { data } = await aiApi.transcribe(blob, language);
        if (!data.text?.trim()) return fail('no-speech');
        onTextRef.current?.(data.text, { mode: 'server', language });
        setState('idle');
        setMessage(`Text added${data.meta?.mock ? ' (MOCK transcription — not real speech recognition)' : ''}. Check and edit it before generating.`);
      } catch (err) {
        setState('error');
        setMessage(err.message || speechErrorMessage('unknown'));
      }
    };
    recorder.start();
    setState('listening');
    setMessage('');
    startTimer(() => recorder.state === 'recording' && recorder.stop());
  };

  const start = () => (mode === 'browser' ? startBrowser() : startServer());
  const stop = () => {
    if (recRef.current) recRef.current.stop();
    if (mediaRef.current?.recorder?.state === 'recording') mediaRef.current.recorder.stop();
  };

  const reason = unsupportedReason(support, serverTranscription);
  if (mode === 'none') {
    return (
      <p className="inline-flex items-start gap-1.5 text-xs text-slate-500" role="note">
        <MicOff className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden /> {reason || 'Voice input is not available.'}
      </p>
    );
  }

  const listening = state === 'listening';
  const processing = state === 'processing';
  const langName = language === 'te' ? 'Telugu' : 'English';

  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={listening ? stop : start}
          disabled={disabled || processing}
          aria-pressed={listening}
          aria-label={listening ? 'Stop recording' : `Speak in ${langName}`}
          className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-medium transition focus:outline-none focus:ring-2 focus:ring-offset-1 disabled:opacity-50 ${
            listening ? 'bg-red-600 text-white focus:ring-red-300' : 'bg-white text-navy-800 ring-1 ring-slate-200 hover:bg-slate-50 focus:ring-navy-200'
          }`}
        >
          {processing ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : listening ? <Square className="h-4 w-4" aria-hidden /> : <Mic className="h-4 w-4" aria-hidden />}
          {processing ? 'Processing…' : listening ? `Stop (${MAX_SECONDS - seconds}s)` : compact ? 'Speak' : `Speak (${langName})`}
        </button>
        {listening && (
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-red-700" aria-live="polite">
            <span className="h-2 w-2 animate-pulse rounded-full bg-red-600" aria-hidden /> Listening…
          </span>
        )}
        {!compact && support.browser && serverTranscription && support.recorder && state !== 'listening' && (
          <label className="inline-flex items-center gap-1.5 text-xs text-slate-600">
            <input type="checkbox" checked={preferServer} onChange={(e) => setPreferServer(e.target.checked)} className="rounded border-slate-300" />
            Use server recognition
          </label>
        )}
      </div>
      {interim && <p className="text-sm italic text-slate-500" aria-live="polite">{interim}</p>}
      {message && (
        <p className={`text-xs ${state === 'error' ? 'text-red-700' : 'text-slate-600'}`} role={state === 'error' ? 'alert' : 'status'}>
          {message}
        </p>
      )}
      {!compact && (
        <p className="text-[11px] text-slate-400">
          {mode === 'browser' ? 'Recognition by your browser’s speech service (needs internet).' : 'Audio is sent to the college server for transcription.'}
        </p>
      )}
    </div>
  );
}
