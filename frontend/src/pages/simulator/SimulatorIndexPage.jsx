import { ExternalLink, Info, MonitorPlay, Upload } from 'lucide-react';
import { useEffect, useState } from 'react';
import { screensApi } from '../../api/endpoints.js';
import LedDisplay, { DEFAULT_SETTINGS } from '../../components/led/LedDisplay.jsx';
import { Card } from '../../components/ui/Card.jsx';
import { EmptyState, ErrorState, LoadingState } from '../../components/ui/States.jsx';
import { useApi } from '../../hooks/useApi.js';

const PRESET_SIZES = [
  { label: 'Gate banner 384×96', widthPx: 384, heightPx: 96 },
  { label: 'Lobby panel 256×128', widthPx: 256, heightPx: 128 },
  { label: 'Full HD 1920×1080', widthPx: 1920, heightPx: 1080 },
];

const inputCls =
  'w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-navy-500 focus:ring-2 focus:ring-navy-100';

export default function SimulatorIndexPage() {
  const screens = useApi((opts) => screensApi.list({ integrationMode: 'simulated', limit: 100 }, opts), []);

  // ---- Local preview playground (nothing is saved or sent anywhere) ----
  const [contentType, setContentType] = useState('scrolling_text');
  const [text, setText] = useState('Welcome to campus! Mid-semester exams begin Monday at 9:30 AM.');
  const [settings, setSettings] = useState(DEFAULT_SETTINGS);
  const [sizeIdx, setSizeIdx] = useState(0);
  const [mediaUrl, setMediaUrl] = useState(null);
  const [fileError, setFileError] = useState('');

  useEffect(() => () => mediaUrl && URL.revokeObjectURL(mediaUrl), [mediaUrl]);

  const set = (key) => (e) => {
    const v = e.target.type === 'number' || e.target.type === 'range' ? Number(e.target.value) : e.target.value;
    setSettings((s) => ({ ...s, [key]: v }));
  };

  const onFile = (e) => {
    setFileError('');
    const file = e.target.files?.[0];
    if (!file) return;
    const wantImage = contentType === 'image';
    const okType = wantImage ? /^image\/(png|jpeg|webp|gif)$/.test(file.type) : /^video\/(mp4|webm)$/.test(file.type);
    if (!okType) {
      setFileError(wantImage ? 'Choose a PNG, JPEG, WebP or GIF image.' : 'Choose an MP4 or WebM video.');
      return;
    }
    const limit = wantImage ? 10 : 50;
    if (file.size > limit * 1024 * 1024) {
      setFileError(`File is larger than ${limit} MB.`);
      return;
    }
    if (mediaUrl) URL.revokeObjectURL(mediaUrl);
    setMediaUrl(URL.createObjectURL(file));
  };

  const previewItem = { title: 'Preview', contentType, content: { text }, displaySettings: settings };
  const isText = contentType === 'scrolling_text' || contentType === 'static_text';

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold text-slate-900 sm:text-2xl">LED Simulator</h1>
        <p className="text-sm text-slate-500">Browser-based stand-in for LED screens while real controller details are unknown</p>
      </div>

      <p className="flex items-start gap-2 rounded-xl bg-violet-50 px-4 py-3 text-sm text-violet-900 ring-1 ring-violet-200">
        <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
        Everything on this page is a simulation. Opening a simulated display does not send anything to a physical LED screen.
      </p>

      <Card title="Simulated displays">
        {screens.loading && <LoadingState label="Loading simulated screens…" />}
        {screens.error && <ErrorState error={screens.error} onRetry={screens.reload} />}
        {screens.data?.length === 0 && (
          <EmptyState title="No simulated screens" description="Run `npm run seed` in the backend to create the demo screens." icon={MonitorPlay} />
        )}
        {screens.data?.length > 0 && (
          <ul className="grid gap-2 sm:grid-cols-3">
            {screens.data.map((s) => (
              <li key={s._id}>
                <a
                  href={s.displayUrl || `/display/${s.slug}`}
                  target="_blank"
                  rel="noreferrer"
                  className="flex items-center justify-between gap-2 rounded-xl bg-navy-900 px-4 py-3 text-sm font-medium text-white hover:bg-navy-800"
                >
                  <span className="min-w-0"><span className="block truncate">{s.name}</span><span className="block truncate text-xs font-normal opacity-70">{s.displayUrl}</span></span>
                  <ExternalLink className="h-4 w-4 shrink-0 opacity-70" aria-hidden />
                </a>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <div className="grid gap-4 lg:grid-cols-5">
        <Card title="Content preview (local only)" className="lg:col-span-3">
          <div className="rounded-xl bg-slate-900 p-3">
            <LedDisplay item={previewItem} dimensions={PRESET_SIZES[sizeIdx]} mediaUrl={mediaUrl} />
          </div>
          <p className="mt-2 text-xs text-slate-500">
            Preview of {PRESET_SIZES[sizeIdx].widthPx}×{PRESET_SIZES[sizeIdx].heightPx} px panel. To save content, use the Display Preview Studio (Announcements → Preview Studio).
          </p>
        </Card>

        <Card title="Display settings" className="lg:col-span-2">
          <form className="grid gap-3 text-sm" onSubmit={(e) => e.preventDefault()}>
            <label className="grid gap-1">
              <span className="font-medium text-slate-700">Panel size</span>
              <select className={inputCls} value={sizeIdx} onChange={(e) => setSizeIdx(Number(e.target.value))}>
                {PRESET_SIZES.map((p, i) => (
                  <option key={p.label} value={i}>{p.label}</option>
                ))}
              </select>
            </label>

            <label className="grid gap-1">
              <span className="font-medium text-slate-700">Content type</span>
              <select className={inputCls} value={contentType} onChange={(e) => { setContentType(e.target.value); setMediaUrl(null); setFileError(''); }}>
                <option value="scrolling_text">Scrolling text</option>
                <option value="static_text">Static text</option>
                <option value="image">Image</option>
                <option value="video">Video</option>
              </select>
            </label>

            {isText ? (
              <>
                <label className="grid gap-1">
                  <span className="font-medium text-slate-700">Message</span>
                  <textarea className={inputCls} rows={3} maxLength={1000} value={text} onChange={(e) => setText(e.target.value)} />
                  <span className="text-right text-xs text-slate-400">{text.length}/1000</span>
                </label>
                <div className="grid grid-cols-2 gap-3">
                  <label className="grid gap-1">
                    <span className="font-medium text-slate-700">Text color</span>
                    <input type="color" className="h-9 w-full rounded-lg border border-slate-200" value={settings.textColor} onChange={set('textColor')} />
                  </label>
                  <label className="grid gap-1">
                    <span className="font-medium text-slate-700">Background</span>
                    <input type="color" className="h-9 w-full rounded-lg border border-slate-200" value={settings.backgroundColor} onChange={set('backgroundColor')} />
                  </label>
                </div>
                <label className="grid gap-1">
                  <span className="font-medium text-slate-700">Font size: {settings.fontSizePx}px</span>
                  <input type="range" min={8} max={Math.min(400, PRESET_SIZES[sizeIdx].heightPx)} value={settings.fontSizePx} onChange={set('fontSizePx')} />
                </label>
                <label className="grid gap-1">
                  <span className="font-medium text-slate-700">Animation</span>
                  <select className={inputCls} value={settings.animation} onChange={set('animation')}>
                    <option value="none">None</option>
                    <option value="scroll_left">Scroll left</option>
                    <option value="scroll_right">Scroll right</option>
                    <option value="fade">Fade</option>
                    <option value="blink">Blink</option>
                  </select>
                </label>
                {contentType === 'scrolling_text' && (
                  <label className="grid gap-1">
                    <span className="font-medium text-slate-700">Scroll speed: {settings.scrollSpeed}</span>
                    <input type="range" min={1} max={10} value={settings.scrollSpeed} onChange={set('scrollSpeed')} />
                  </label>
                )}
              </>
            ) : (
              <label className="grid gap-1">
                <span className="font-medium text-slate-700">{contentType === 'image' ? 'Image file' : 'Video file'}</span>
                <span className="flex items-center gap-2 rounded-lg border border-dashed border-slate-300 px-3 py-2 text-slate-500">
                  <Upload className="h-4 w-4" aria-hidden />
                  <input
                    type="file"
                    accept={contentType === 'image' ? 'image/png,image/jpeg,image/webp,image/gif' : 'video/mp4,video/webm'}
                    onChange={onFile}
                    className="w-full text-xs"
                  />
                </span>
                <span className="text-xs text-slate-400">Previewed in your browser only — not uploaded.</span>
                {fileError && <span className="text-xs font-medium text-red-600">{fileError}</span>}
              </label>
            )}

            <button
              type="button"
              onClick={() => { setSettings(DEFAULT_SETTINGS); setText(''); setMediaUrl(null); }}
              className="rounded-lg bg-white px-3 py-2 font-medium text-slate-700 ring-1 ring-slate-200 hover:bg-slate-50"
            >
              Reset preview
            </button>
          </form>
        </Card>
      </div>
    </div>
  );
}
