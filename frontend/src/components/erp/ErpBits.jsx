import { Building2, FlaskConical, ShieldCheck } from 'lucide-react';
import { Link } from 'react-router-dom';
import { CONNECTION_STATES, RECORD_STATUS, RUN_STATUS } from '../../erp/erpMeta.js';

const pill = 'inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset';

export function ConnectionStateBadge({ state }) {
  const m = CONNECTION_STATES[state] || CONNECTION_STATES.inactive;
  return (
    <span className={`${pill} ${m.cls}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${m.dot}`} aria-hidden />
      {m.label}
    </span>
  );
}

export function RunStatusBadge({ status }) {
  const m = RUN_STATUS[status] || RUN_STATUS.running;
  return <span className={`${pill} ${m.cls}`}>{m.label}</span>;
}

export function RecordStatusBadge({ status, ignored }) {
  const m = RECORD_STATUS[ignored ? 'ignored' : status] || RECORD_STATUS.unchanged;
  return <span className={`${pill} ${m.cls}`}>{m.label}</span>;
}

/** Information banner (violet) explaining MOCK data. */
export function MockBanner({ children }) {
  return (
    <div role="note" className="flex items-start gap-2 rounded-lg bg-violet-50 px-3 py-2.5 text-sm text-violet-900 ring-1 ring-violet-200">
      <FlaskConical className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
      <div className="flex-1">{children}</div>
    </div>
  );
}

/** Clear marker that data comes from the MOCK connection (never a real ERP). */
export function MockTag({ className = '' }) {
  return (
    <span className={`${pill} bg-violet-50 text-violet-700 ring-violet-200 ${className}`} title="Sample data from the built-in mock ERP — not real college data">
      <FlaskConical className="h-3 w-3" aria-hidden /> MOCK
    </span>
  );
}

export function LiveTag({ verified }) {
  return verified ? (
    <span className={`${pill} bg-emerald-50 text-emerald-700 ring-emerald-200`}>
      <ShieldCheck className="h-3 w-3" aria-hidden /> Verified live ERP
    </span>
  ) : null;
}

/** Shown on announcement pages: where an ERP draft came from. */
export function ErpSourceCard({ announcement: a }) {
  if (!a?.erpSource) return null;
  const s = a.erpSource;
  return (
    <section className="rounded-xl border border-sky-100 bg-white p-4 shadow-sm" aria-label="ERP source">
      <h2 className="flex flex-wrap items-center gap-2 text-sm font-semibold text-slate-900">
        <Building2 className="h-4 w-4 text-sky-600" aria-hidden /> Imported from the ERP {s.mock && <MockTag />}
      </h2>
      <dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1 text-xs text-slate-600 sm:grid-cols-4">
        <div><dt className="text-slate-400">Connection</dt><dd className="font-medium text-slate-800">{s.connection?.name || '—'}</dd></div>
        <div><dt className="text-slate-400">Record</dt><dd className="font-medium text-slate-800">{s.type} · {s.externalId}</dd></div>
        <div><dt className="text-slate-400">Version</dt><dd className="font-medium text-slate-800">v{s.version}</dd></div>
        <div><dt className="text-slate-400">Audience</dt><dd className="font-medium capitalize text-slate-800">{a.audience || 'all'}</dd></div>
      </dl>
      {a.targetDepartments?.length > 0 && <p className="mt-2 text-xs text-slate-600">Departments: {a.targetDepartments.map((d) => d.code || d).join(', ')}</p>}
      {s.mock && <p className="mt-2 text-xs font-medium text-violet-700">Made from MOCK sample data — do not approve it as a real notice.</p>}
      <p className="mt-2 text-[11px] text-slate-400">ERP data only creates drafts. Approval and publishing work exactly as for any announcement.</p>
      {s.record && (
        <Link to={`/erp/records/${s.record}`} className="mt-1 inline-block text-xs font-medium text-navy-700 hover:underline">
          View the imported record
        </Link>
      )}
    </section>
  );
}
