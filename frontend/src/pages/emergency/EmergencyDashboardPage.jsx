import { BellRing, ChevronRight, ClipboardCheck, History, Plus, Send, Siren } from 'lucide-react';
import { Link } from 'react-router-dom';
import { emergencyApi } from '../../api/endpoints.js';
import { PERM } from '../../auth/permissions.js';
import { useAuth } from '../../auth/useAuth.js';
import { EmergencyStatusBadge, SeverityBadge } from '../../components/emergency/AlertBits.jsx';
import { Card } from '../../components/ui/Card.jsx';
import { ErrorState, LoadingState } from '../../components/ui/States.jsx';
import { useApi } from '../../hooks/useApi.js';
import { useLiveEvent } from '../../realtime/RealtimeContext.js';
import { SEVERITY, SEVERITY_ORDER } from '../../schedules/scheduleMeta.js';
import { formatDateTime, timeAgo } from '../../utils/format.js';

/**
 * EMERGENCY DASHBOARD  —  /emergency
 * Live alerts first (most severe first), then alerts waiting for authorisation, authorised alerts
 * waiting to be published, and recent history. Updates live over Socket.IO.
 */
function AlertRow({ a }) {
  return (
    <li>
      <Link to={`/emergency/${a._id}`} className="flex items-center gap-3 rounded-xl px-3 py-2.5 ring-1 ring-slate-200 hover:bg-slate-50">
        <SeverityBadge severity={a.severity} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-semibold text-slate-900">{a.title}</span>
          <span className="block truncate text-xs text-slate-500">{a.targetScreens.length} screen(s) · by {a.createdBy?.name} · {timeAgo(a.createdAt)}</span>
        </span>
        <ChevronRight className="h-4 w-4 shrink-0 text-slate-300" aria-hidden />
      </Link>
    </li>
  );
}

export default function EmergencyDashboardPage() {
  const { can } = useAuth();
  const { data, error, loading, reload } = useApi((opts) => emergencyApi.dashboard(opts), [], { pollMs: 30000 });
  useLiveEvent(['emergency:created', 'emergency:approved', 'emergency:rejected', 'emergency:published', 'emergency:activated', 'emergency:expired', 'emergency:cancelled'], () => reload());

  return (
    <div className="space-y-4 pb-20 md:pb-0">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-xl font-bold text-slate-900 sm:text-2xl"><Siren className="h-6 w-6 text-red-600" aria-hidden />Emergency alerts</h1>
          <p className="text-sm text-slate-500">Authorised alerts take over their screens until they expire or are cancelled</p>
        </div>
        <div className="flex gap-2">
          <Link to="/emergency/history" className="inline-flex items-center gap-1.5 rounded-lg bg-white px-3 py-2.5 text-sm font-medium text-slate-700 ring-1 ring-slate-200 hover:bg-slate-50">
            <History className="h-4 w-4" aria-hidden /> History
          </Link>
          {can(PERM.EMERGENCY_CREATE) && (
            <Link to="/emergency/new" className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-3 py-2.5 text-sm font-semibold text-white hover:bg-red-700">
              <Plus className="h-4 w-4" aria-hidden /> New alert
            </Link>
          )}
        </div>
      </div>

      {loading && <LoadingState label="Loading alerts…" />}
      {error && <ErrorState error={error} onRetry={reload} />}
      {data && (
        <>
          {data.live.length > 0 ? (
            <div className="space-y-3">
              {data.live.map((a) => {
                const sev = SEVERITY[a.severity];
                return (
                  <Link key={a._id} to={`/emergency/${a._id}`} className={`block rounded-2xl border-l-8 bg-white p-4 shadow-sm ring-1 ring-slate-200 ${sev.border}`}>
                    <div className="flex flex-wrap items-center gap-2">
                      <SeverityBadge severity={a.severity} />
                      <EmergencyStatusBadge status={a.status} />
                    </div>
                    <p className="mt-2 text-lg font-bold text-slate-900">{a.title}</p>
                    <p className="text-sm text-slate-700">{a.message}</p>
                    <p className="mt-2 text-xs text-slate-500">
                      On {a.targetScreens.map((s) => s.name).join(', ')} · until {formatDateTime(a.endAt)}
                    </p>
                  </Link>
                );
              })}
            </div>
          ) : (
            <p className="flex items-center gap-2 rounded-xl bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800 ring-1 ring-emerald-200">
              <BellRing className="h-4 w-4" aria-hidden /> No emergency alert is live. Screens show their normal and scheduled content.
            </p>
          )}

          <div className="grid gap-4 lg:grid-cols-2">
            <Card title={<span className="inline-flex items-center gap-1.5"><ClipboardCheck className="h-4 w-4" aria-hidden />Waiting for authorisation ({data.pending.length})</span>}>
              {data.pending.length === 0 ? <p className="text-sm text-slate-500">Nothing waiting.</p> : <ul className="space-y-2">{data.pending.map((a) => <AlertRow key={a._id} a={a} />)}</ul>}
            </Card>
            <Card title={<span className="inline-flex items-center gap-1.5"><Send className="h-4 w-4" aria-hidden />Authorised — ready to publish ({data.approved.length})</span>}>
              {data.approved.length === 0 ? <p className="text-sm text-slate-500">Nothing waiting.</p> : <ul className="space-y-2">{data.approved.map((a) => <AlertRow key={a._id} a={a} />)}</ul>}
            </Card>
          </div>

          <Card title="Recent">
            {data.recent.length === 0 ? <p className="text-sm text-slate-500">No past alerts.</p> : (
              <ul className="divide-y divide-slate-100">
                {data.recent.map((a) => (
                  <li key={a._id}>
                    <Link to={`/emergency/${a._id}`} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
                      <span className="flex min-w-0 items-center gap-2"><SeverityBadge severity={a.severity} /><span className="truncate font-medium text-slate-800">{a.title}</span></span>
                      <span className="flex items-center gap-2 text-xs text-slate-500">{formatDateTime(a.updatedAt)} <EmergencyStatusBadge status={a.status} /></span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
            <p className="mt-3 text-xs text-slate-500">
              Last 30 days: {SEVERITY_ORDER.map((sv) => `${SEVERITY[sv].label} ${data.last30dBySeverity[sv] || 0}`).join(' · ')}
            </p>
          </Card>
        </>
      )}
    </div>
  );
}
