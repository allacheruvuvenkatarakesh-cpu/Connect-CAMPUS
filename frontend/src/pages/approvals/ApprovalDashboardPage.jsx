import { AlertTriangle, CheckCircle2, ChevronRight, ClipboardCheck, Clock, Flame, History, Inbox, XCircle } from 'lucide-react';
import { Link } from 'react-router-dom';
import { approvalsApi } from '../../api/endpoints.js';
import { useAuth } from '../../auth/useAuth.js';
import { AnnouncementStatusBadge, CategoryBadge, PriorityBadge } from '../../components/announcements/AnnouncementBadges.jsx';
import { Card, StatCard } from '../../components/ui/Card.jsx';
import { EmptyState, ErrorState, LoadingState } from '../../components/ui/States.jsx';
import { useApi } from '../../hooks/useApi.js';
import { useLiveEvent, useRealtime } from '../../realtime/RealtimeContext.js';
import { approvalActionMeta } from '../../utils/announcementMeta.js';
import { formatWindow } from '../../utils/datetime.js';
import { timeAgo } from '../../utils/format.js';

function QueueList({ items, empty }) {
  if (!items?.length) return <p className="py-4 text-center text-sm text-slate-500">{empty}</p>;
  return (
    <ul className="divide-y divide-slate-100">
      {items.map((a) => (
        <li key={a._id}>
          <Link to={`/approvals/${a._id}`} className="flex items-center gap-3 py-3 hover:bg-slate-50 sm:px-2">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap gap-1.5">
                <CategoryBadge category={a.category} />
                <PriorityBadge priority={a.priority} />
              </div>
              <p className="mt-1 truncate text-sm font-semibold text-slate-900">{a.title}</p>
              <p className="truncate text-xs text-slate-500">
                {a.createdBy?.name} · submitted {timeAgo(a.submittedAt)} · {formatWindow(a.startAt, a.endAt)}
              </p>
            </div>
            <ChevronRight className="h-4 w-4 shrink-0 text-slate-300" aria-hidden />
          </Link>
        </li>
      ))}
    </ul>
  );
}

/** Principal's home for approvals: workload at a glance, urgent items first. */
export default function ApprovalDashboardPage() {
  const { user } = useAuth();
  const { connected } = useRealtime();
  const summary = useApi((opts) => approvalsApi.summary(opts), [], { pollMs: 60000 });

  // Live: refresh when anything is submitted, approved or rejected.
  useLiveEvent(['announcement:submitted', 'announcement:approved', 'announcement:rejected'], () => summary.reload());

  if (summary.loading) return <LoadingState label="Loading approvals…" />;
  if (summary.error) return <ErrorState error={summary.error} onRetry={summary.reload} />;
  const d = summary.data;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900 sm:text-2xl">Approvals</h1>
          <p className="flex items-center gap-2 text-sm text-slate-500">
            Welcome, {user.name}.
            <span className={`inline-flex items-center gap-1 text-xs ${connected ? 'text-emerald-600' : 'text-slate-400'}`}>
              <span className={`h-1.5 w-1.5 rounded-full ${connected ? 'bg-emerald-500' : 'bg-slate-300'}`} aria-hidden />
              {connected ? 'Live updates on' : 'Live updates off'}
            </span>
          </p>
        </div>
        <div className="flex gap-2">
          <Link to="/approvals/history" className="inline-flex items-center gap-1.5 rounded-lg bg-white px-3 py-2.5 text-sm font-medium text-slate-700 ring-1 ring-slate-200 hover:bg-slate-50">
            <History className="h-4 w-4" aria-hidden /> History
          </Link>
          <Link to="/approvals/pending" className="inline-flex items-center gap-1.5 rounded-lg bg-navy-900 px-4 py-2.5 text-sm font-medium text-white hover:bg-navy-800">
            <ClipboardCheck className="h-4 w-4" aria-hidden /> Review queue
          </Link>
        </div>
      </div>

      {d.counts.emergencyPending > 0 && (
        <Link
          to="/approvals/pending?emergency=true&sort=priority"
          className="flex items-center gap-3 rounded-2xl bg-red-600 p-4 text-white shadow-sm hover:bg-red-700"
        >
          <AlertTriangle className="h-6 w-6 shrink-0" aria-hidden />
          <div className="flex-1">
            <p className="font-semibold">
              {d.counts.emergencyPending} emergency alert{d.counts.emergencyPending > 1 ? 's' : ''} awaiting authorisation
            </p>
            <p className="text-sm text-red-100">Review now. Emergency alerts override normal screen content once published.</p>
          </div>
          <ChevronRight className="h-5 w-5" aria-hidden />
        </Link>
      )}

      <section className="grid grid-cols-2 gap-3 lg:grid-cols-5" aria-label="Approval statistics">
        <StatCard label="Pending" value={d.counts.pending} icon={Clock} tone="amber" hint="Awaiting your review" />
        <StatCard label="High priority" value={d.counts.highPriorityPending} icon={Flame} tone="red" hint="Pending, high priority" />
        <StatCard label="Emergency" value={d.counts.emergencyPending} icon={AlertTriangle} tone="red" hint="Awaiting authorisation" />
        <StatCard label="Approved" value={d.counts.approvedTotal} icon={CheckCircle2} tone="green" hint={`${d.today.approved} today`} />
        <StatCard label="Rejected" value={d.counts.rejected} icon={XCircle} tone="slate" hint={`${d.today.rejected} today`} />
      </section>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Emergency alerts awaiting authorisation">
          <QueueList items={d.emergencies} empty="No emergency alerts waiting." />
        </Card>
        <Card title="High-priority announcements">
          <QueueList items={d.highPriority} empty="No high-priority items waiting." />
        </Card>
        <Card
          title="Recently submitted"
          action={<Link to="/approvals/pending?sort=newest" className="text-xs font-medium text-navy-700 hover:underline">View all</Link>}
        >
          {d.recentlySubmitted.length ? (
            <QueueList items={d.recentlySubmitted} />
          ) : (
            <EmptyState icon={Inbox} title="All caught up" description="New submissions appear here instantly." />
          )}
        </Card>
        <Card title="Your recent decisions">
          {d.myRecentDecisions.length === 0 ? (
            <p className="py-4 text-center text-sm text-slate-500">You haven't reviewed anything yet.</p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {d.myRecentDecisions.map((e) => {
                const m = approvalActionMeta(e.action);
                return (
                  <li key={e._id} className="flex items-start gap-3 py-3">
                    <span className={`mt-0.5 shrink-0 rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${m.cls}`}>{m.label}</span>
                    <div className="min-w-0 flex-1">
                      <Link to={`/announcements/${e.announcementId}`} className="block truncate text-sm font-medium text-slate-800 hover:underline">
                        {e.announcementTitle}
                      </Link>
                      {e.reason && <p className="truncate text-xs text-red-700">{e.reason}</p>}
                      <p className="text-xs text-slate-400">
                        {e.submittedBy?.name ? `by ${e.submittedBy.name} · ` : ''}
                        {timeAgo(e.at)}
                      </p>
                    </div>
                    {e.currentStatus && <AnnouncementStatusBadge status={e.currentStatus} />}
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}
