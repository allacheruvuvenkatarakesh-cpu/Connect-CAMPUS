const STYLES = {
  online: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  offline: 'bg-red-50 text-red-700 ring-red-200',
  unknown: 'bg-slate-100 text-slate-600 ring-slate-200',
  connected: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  disconnected: 'bg-red-50 text-red-700 ring-red-200',
  connecting: 'bg-amber-50 text-amber-700 ring-amber-200',
  simulated: 'bg-violet-50 text-violet-700 ring-violet-200',
  demo: 'bg-amber-50 text-amber-800 ring-amber-200',
  hardware: 'bg-navy-50 text-navy-700 ring-navy-200',
};

const DOT = { online: 'bg-emerald-500', offline: 'bg-red-500', unknown: 'bg-slate-400', connected: 'bg-emerald-500', disconnected: 'bg-red-500', connecting: 'bg-amber-500' };

export default function StatusBadge({ status, label }) {
  const key = String(status || 'unknown').toLowerCase();
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${STYLES[key] || STYLES.unknown}`}>
      {DOT[key] && <span className={`h-1.5 w-1.5 rounded-full ${DOT[key]}`} aria-hidden />}
      {label || key.charAt(0).toUpperCase() + key.slice(1)}
    </span>
  );
}
