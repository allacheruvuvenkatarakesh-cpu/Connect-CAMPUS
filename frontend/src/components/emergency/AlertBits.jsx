import LedDisplay from '../led/LedDisplay.jsx';
import { EMERGENCY_STATUS, SEVERITY } from '../../schedules/scheduleMeta.js';

export function SeverityBadge({ severity, className = '' }) {
  const m = SEVERITY[severity] || SEVERITY.low;
  return <span className={`inline-flex items-center rounded px-1.5 py-0.5 text-[11px] font-bold uppercase tracking-wide ${m.cls} ${className}`}>{m.label}</span>;
}

export function EmergencyStatusBadge({ status }) {
  const m = EMERGENCY_STATUS[status] || EMERGENCY_STATUS.pending_approval;
  return <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-semibold ring-1 ring-inset ${m.cls}`}>{m.label}</span>;
}

/** What the alert looks like on an LED panel (simulation; the emergency template is applied). */
export function AlertPreview({ title, message, severity, dimensions = { widthPx: 384, heightPx: 128 } }) {
  return (
    <div className="rounded-xl bg-slate-900 p-2">
      <LedDisplay
        item={{
          id: 'preview',
          title: title || 'Emergency',
          contentType: 'static_text',
          text: message || 'Your emergency message appears here',
          template: 'emergency_alert',
          isEmergency: true,
          severity,
          displaySettings: { animation: severity === 'critical' ? 'blink' : 'none', textAlign: 'center', fontSizePx: Math.round(dimensions.heightPx * 0.22), fontFamily: 'condensed' },
        }}
        dimensions={dimensions}
        dotMatrix={false}
      />
      <p className="mt-1.5 text-center text-[11px] text-slate-400">Preview (simulation) · {dimensions.widthPx}×{dimensions.heightPx}</p>
    </div>
  );
}
