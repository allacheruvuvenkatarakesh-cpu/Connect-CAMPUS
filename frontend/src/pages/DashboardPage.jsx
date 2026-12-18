import {
  Activity,
  CalendarClock,
  CheckCircle2,
  Clock,
  HelpCircle,
  Megaphone,
  Monitor,
  RefreshCw,
  ServerCog,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { dashboardApi } from '../api/endpoints.js';
import { Card, StatCard } from '../components/ui/Card.jsx';
import { EmptyState, ErrorState, LoadingState } from '../components/ui/States.jsx';
import StatusBadge from '../components/ui/StatusBadge.jsx';
import { useApi } from '../hooks/useApi.js';
import { formatUptime, humanize, timeAgo } from '../utils/format.js';

export default function DashboardPage() {
  // Poll every 30s until Socket.IO live updates arrive in Phase 5.
  const { data, error, loading, refreshing, reload } = useApi((opts) => dashboardApi.summary(opts), [], { pollMs: 30000 });

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900 sm:text-2xl">Dashboard</h1>
          <p className="text-sm text-slate-500">Campus screens and announcements at a glance</p>
        </div>
        <button
          type="button"
          onClick={reload}
          disabled={refreshing}
          className="inline-flex items-center gap-1.5 rounded-lg bg-white px-3 py-2 text-sm font-medium text-navy-700 shadow-sm ring-1 ring-slate-200 hover:bg-navy-50 disabled:opacity-60"
        >
          <RefreshCw className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} aria-hidden />
          <span className="hidden sm:inline">Refresh</span>
        </button>
      </div>

      {loading && <LoadingState label="Loading dashboard…" />}
      {error && <ErrorState error={error} onRetry={reload} />}

      {data && (
        <>
          {data.screens.demo > 0 && (
            <p className="rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900 ring-1 ring-amber-200">
              {data.screens.demo} demo screen{data.screens.demo > 1 ? 's are' : ' is'} shown. Demo screens render only in the
              browser <Link to="/simulator" className="font-semibold underline">LED simulator</Link> and are not connected to physical hardware.
            </p>
          )}

          <section aria-label="Screen statistics" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <StatCard label="Total screens" value={data.screens.total} icon={Monitor} hint={`${data.screens.hardware} hardware · ${data.screens.simulated} simulated`} />
            <StatCard label="Online" value={data.screens.online} icon={Wifi} tone="green" hint="Heartbeat received recently" />
            <StatCard label="Offline" value={data.screens.offline} icon={WifiOff} tone="red" hint="Heartbeat overdue" />
            <StatCard label="Status unknown" value={data.screens.unknown} icon={HelpCircle} tone="slate" hint="No heartbeat yet" />
          </section>

          <section aria-label="Announcement statistics" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <StatCard label="Announcements" value={data.announcements.total} icon={Megaphone} />
            <StatCard label="Pending approval" value={data.announcements.pendingApproval} icon={Clock} tone="amber" />
            <StatCard label="Published" value={data.announcements.published} icon={CheckCircle2} tone="green" />
            <StatCard label="Active schedules" value={data.schedules.active} icon={CalendarClock} />
          </section>

          <div className="grid gap-4 lg:grid-cols-3">
            <Card title="Recent activity" className="lg:col-span-2">
              {data.recentActivity.length === 0 ? (
                <EmptyState title="No activity yet" description="Actions such as approvals and publishing will appear here." icon={Activity} />
              ) : (
                <ul className="divide-y divide-slate-100">
                  {data.recentActivity.map((a) => (
                    <li key={a.id} className="flex items-start justify-between gap-3 py-2.5">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-slate-800">{a.message || humanize(a.action)}</p>
                        <p className="text-xs text-slate-500">
                          {a.actor.name} · {humanize(a.action)}
                        </p>
                      </div>
                      <span className="shrink-0 text-xs text-slate-400">{timeAgo(a.at)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </Card>

            <Card title="System health" action={<ServerCog className="h-4 w-4 text-slate-400" aria-hidden />}>
              <dl className="space-y-3 text-sm">
                <div className="flex items-center justify-between">
                  <dt className="text-slate-500">API</dt>
                  <dd><StatusBadge status="online" label="Up" /></dd>
                </div>
                <div className="flex items-center justify-between">
                  <dt className="text-slate-500">Database</dt>
                  <dd><StatusBadge status={data.systemHealth.database} /></dd>
                </div>
                <div className="flex items-center justify-between">
                  <dt className="text-slate-500">Gateways online</dt>
                  <dd className="font-medium text-slate-800">
                    {data.gateways.online} / {data.gateways.total}
                  </dd>
                </div>
                <div className="flex items-center justify-between">
                  <dt className="text-slate-500">API uptime</dt>
                  <dd className="font-medium text-slate-800">{formatUptime(data.systemHealth.uptimeSeconds)}</dd>
                </div>
                <p className="border-t border-slate-100 pt-3 text-xs text-slate-500">
                  “Online” means the gateway/receiver is reachable. It does not confirm what a physical LED is showing.
                </p>
              </dl>
            </Card>
          </div>
        </>
      )}
    </div>
  );
}
