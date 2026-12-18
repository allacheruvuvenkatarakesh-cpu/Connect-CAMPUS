import { MonitorPlay } from 'lucide-react';
import { useState } from 'react';
import LedDisplay from '../led/LedDisplay.jsx';

const FALLBACK = { name: 'Generic 384 × 96 panel', dimensions: { widthPx: 384, heightPx: 96 } };

/**
 * SIMULATED preview of how an announcement could look on an LED panel of the selected size.
 * It is rendered in the browser only — it is not a physical screen and sends nothing to hardware.
 */
export default function LedPreview({ item, screens = [] }) {
  const options = screens.length ? screens : [FALLBACK];
  const [index, setIndex] = useState(0);
  const target = options[Math.min(index, options.length - 1)];
  const dims = target.dimensions || FALLBACK.dimensions;
  const duration = Number(item?.displaySettings?.durationSeconds) || 30;
  const tooBig = Number(item?.displaySettings?.fontSizePx) > dims.heightPx;

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 rounded bg-violet-600 px-2 py-0.5 text-[11px] font-bold uppercase tracking-wider text-white">
          <MonitorPlay className="h-3.5 w-3.5" aria-hidden /> Simulated preview
        </span>
        {options.length > 1 && (
          <label className="flex items-center gap-1.5 text-xs text-slate-600">
            Preview on
            <select
              value={index}
              onChange={(e) => setIndex(Number(e.target.value))}
              className="rounded-md border border-slate-200 bg-white px-2 py-1 text-xs"
            >
              {options.map((s, i) => (
                <option key={s._id || i} value={i}>{s.name}</option>
              ))}
            </select>
          </label>
        )}
      </div>

      <div className="rounded-xl bg-slate-900 p-2 sm:p-3">
        <LedDisplay key={`${dims.widthPx}x${dims.heightPx}`} item={item} dimensions={dims} />
        {/* Display-duration indicator: one pass = this announcement's slot in the rotation */}
        <div className="mt-2 h-1 overflow-hidden rounded bg-white/10" aria-hidden>
          <div key={duration} className="h-full origin-left bg-amber-400" style={{ animation: `led-progress ${duration}s linear infinite` }} />
        </div>
      </div>

      <p className="text-xs text-slate-500">
        {target.name} · {dims.widthPx}×{dims.heightPx} px · shows for {duration}s per rotation. This is a browser simulation, not a
        physical LED screen.
      </p>
      {tooBig && (
        <p className="text-xs font-medium text-amber-700">
          Font size ({item.displaySettings.fontSizePx}px) is taller than this panel ({dims.heightPx}px), so text will be clipped.
        </p>
      )}
    </div>
  );
}
