import { ArrowLeft, Ban, CalendarClock, History, Info, Monitor, Pencil } from 'lucide-react';
import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { schedulesApi } from '../../api/endpoints.js';
import DeliveryBadge from '../../components/led/DeliveryBadge.jsx';
import { Card } from '../../components/ui/Card.jsx';
import Dialog from '../../components/ui/Dialog.jsx';
import { Button, Field, TextInput } from '../../components/ui/Form.jsx';
import { ErrorState, LoadingState } from '../../components/ui/States.jsx';
import { useToast } from '../../components/ui/ToastContext.js';
import { useApi } from '../../hooks/useApi.js';
import { useLiveEvent } from '../../realtime/RealtimeContext.js';
import { SCHEDULE_STATUS, timeOf } from '../../schedules/scheduleMeta.js';
import { formatDateTime, humanize } from '../../utils/format.js';
import { RunBadge } from './ScheduleCalendarPage.jsx';

/**
 * SCHEDULE DETAILS  —  /schedules/:id
 * Settings, next occurrences, every run (history) with its per-screen delivery outcome, the
 * deliveries, the edit history, and Edit / Cancel for LED Operators and Super Admins.
 */
function Row({ label, children }) {
  return (
    <div className="flex items-start justify-between gap-4 py-2 text-sm">
      <dt className="text-slate-500">{label}</dt>
      <dd className="text-right font-medium text-slate-800">{children || '—'}</dd>
    </div>
  );
}

export default function ScheduleDetailsPage() {
  const { id } = useParams();
  const toast = useToast();
  const { data: s, error, loading, reload } = useApi((opts) => schedulesApi.get(id, opts), [id]);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  useLiveEvent(['schedule:activated', 'schedule:expired', 'schedule:failed', 'schedule:cancelled', 'schedule:updated', 'delivery:update'], (p) => {
    if (!p?.scheduleId || p.scheduleId === id) reload();
  });

  if (loading) return <LoadingState label="Loading schedule…" />;
  if (error) return <ErrorState error={error} onRetry={reload} />;

  const status = SCHEDULE_STATUS[s.status] || SCHEDULE_STATUS.scheduled;
  const cancel = async () => {
    setBusy(true);
    try {
      await schedulesApi.cancel(id, reason.trim());
      toast.success('Schedule cancelled. Its content was removed from the screens.');
      setCancelOpen(false);
      reload();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4 pb-20 md:pb-0">
      <Link to="/schedules" className="inline-flex items-center gap-1 text-sm font-medium text-navy-700 hover:underline">
        <ArrowLeft className="h-4 w-4" aria-hidden /> Schedules
      </Link>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-xl font-bold text-slate-900 sm:text-2xl">{s.announcement.title}</h1>
          <p className="text-sm text-slate-500">{s.recurrenceLabel}</p>
        </div>
        <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset ${status.cls}`}>{status.label}</span>
      </div>

      {s.lastRunStatus === 'failed' && s.lastError && (
        <p className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-800 ring-1 ring-red-200">Last occurrence failed: {s.lastError}</p>
      )}

      <div className="flex flex-wrap gap-2 text-sm">
        {s.actions.canEdit && (
          <Link to={`/schedules/${id}/edit`} className="inline-flex items-center gap-1.5 rounded-lg bg-white px-4 py-2 font-medium text-slate-700 ring-1 ring-slate-200 hover:bg-slate-50">
            <Pencil className="h-4 w-4" aria-hidden /> Edit
          </Link>
        )}
        {s.actions.canCancel && (
          <Button variant="danger" onClick={() => setCancelOpen(true)}>
            <Ban className="h-4 w-4" aria-hidden /> Cancel schedule
          </Button>
        )}
        <Link to={`/announcements/${s.announcement._id}`} className="inline-flex items-center gap-1.5 rounded-lg bg-white px-4 py-2 font-medium text-slate-700 ring-1 ring-slate-200 hover:bg-slate-50">
          Announcement
        </Link>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <Card title="Settings">
          <dl className="divide-y divide-slate-100">
            <Row label="Dates">{s.startDate === s.endDate ? s.startDate : `${s.startDate} → ${s.endDate}`}</Row>
            <Row label="Time">{s.startTime}–{s.endTime} ({s.timezone})</Row>
            <Row label="Repeats">{s.recurrenceLabel}</Row>
            {s.recurrence.exceptDates?.length > 0 && <Row label="Skipped">{s.recurrence.exceptDates.join(', ')}</Row>}
            <Row label="Overlaps">{s.conflictPolicy === 'priority' ? `Priority rule (priority ${s.priority})` : 'Exclusive'}</Row>
            <Row label="Created by">{s.createdBy?.name}</Row>
            <Row label="Revision">{String(s.revision)}</Row>
            {s.notes && <Row label="Notes">{s.notes}</Row>}
            {s.cancelledAt && <Row label="Cancelled">{formatDateTime(s.cancelledAt)}{s.cancelReason ? ` — ${s.cancelReason}` : ''}</Row>}
          </dl>
        </Card>
        <Card title={<span className="inline-flex items-center gap-1.5"><Monitor className="h-4 w-4" aria-hidden />Screens</span>}>
          <ul className="divide-y divide-slate-100">
            {s.screens.map((x) => (
              <li key={x._id} className="flex items-center justify-between gap-2 py-2 text-sm">
                <Link to={`/screens/${x._id}`} className="font-medium text-slate-800 hover:underline">{x.name}</Link>
                <span className="text-xs text-slate-500">{x.integrationMode === 'simulated' ? 'simulated display' : 'physical (gateway)'}{x.displayStatus !== 'active' ? ` · ${x.displayStatus}` : ''}</span>
              </li>
            ))}
          </ul>
          <h3 className="mt-4 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500"><CalendarClock className="h-3.5 w-3.5" aria-hidden />Next occurrences</h3>
          {s.upcoming.length === 0 ? <p className="mt-1 text-sm text-slate-500">None.</p> : (
            <ul className="mt-1 space-y-0.5 text-sm text-slate-700">
              {s.upcoming.map((o) => <li key={o.key}>{formatDateTime(o.start)} → {timeOf(o.end)}</li>)}
            </ul>
          )}
        </Card>
      </div>

      <Card title={<span className="inline-flex items-center gap-1.5"><History className="h-4 w-4" aria-hidden />Occurrence history</span>}>
        {s.runs.length === 0 && <p className="text-sm text-slate-500">No occurrence has started yet.</p>}
        <ul className="divide-y divide-slate-100">
          {s.runs.map((r) => (
            <li key={r._id} className="py-2.5 text-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-medium text-slate-800">{formatDateTime(r.start)} → {timeOf(r.end)}{s.revision !== r.revision ? <span className="text-xs font-normal text-slate-400"> (revision {r.revision})</span> : null}</span>
                <RunBadge status={r.status} />
              </div>
              {r.activatedLate && <p className="text-xs text-amber-700">Started late (the server was not running at the start time).</p>}
              {r.error && r.status !== 'active' && <p className="text-xs text-red-700">{r.errorCode ? `${r.errorCode}: ` : ''}{r.error}</p>}
              {r.screens.length > 0 && (
                <ul className="mt-1 flex flex-wrap gap-1.5">
                  {r.screens.map((x, i) => (
                    <li key={i} className="text-xs text-slate-600">
                      {x.screenName}: {x.skipped ? <span className="text-amber-700">skipped ({x.skipped})</span> : <span className="font-medium">{humanize(x.deliveryState || 'unknown')}</span>}
                    </li>
                  ))}
                </ul>
              )}
            </li>
          ))}
        </ul>
      </Card>

      <div className="grid gap-4 md:grid-cols-2">
        <Card title="Deliveries">
          {s.deliveries.length === 0 && <p className="text-sm text-slate-500">Nothing delivered yet.</p>}
          <ul className="divide-y divide-slate-100">
            {s.deliveries.map((d) => (
              <li key={d._id} className="flex items-center justify-between gap-2 py-2 text-sm">
                <span className="min-w-0">
                  <span className="block truncate font-medium text-slate-800">{d.screen}</span>
                  <span className="block text-xs text-slate-500">{formatDateTime(d.createdAt)} · {humanize(d.trigger)}{d.errorCode ? ` · ${d.errorCode}` : ''}</span>
                </span>
                <DeliveryBadge state={d.state} isSimulated={d.isSimulated} />
              </li>
            ))}
          </ul>
          <p className="mt-2 flex items-start gap-1.5 text-xs text-slate-500"><Info className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />States come from acknowledgements. “(simulated)” = browser display page, not a physical LED.</p>
        </Card>
        <Card title="Changes">
          <ol className="space-y-2 border-l-2 border-slate-200 pl-4 text-sm">
            {s.changes.slice().reverse().map((c, i) => (
              <li key={i}>
                <span className="font-medium text-slate-800">{humanize(c.action)}</span>
                <span className="text-xs text-slate-500"> · {formatDateTime(c.at)}{c.by ? ` · ${c.by.name}` : ' · system'}</span>
                {c.detail && <span className="block text-xs text-slate-600">{c.detail}</span>}
              </li>
            ))}
          </ol>
        </Card>
      </div>

      <Dialog
        open={cancelOpen}
        title="Cancel this schedule?"
        onClose={() => setCancelOpen(false)}
        footer={
          <>
            <Button variant="secondary" onClick={() => setCancelOpen(false)}>Keep it</Button>
            <Button variant="danger" loading={busy} onClick={cancel}>Cancel schedule</Button>
          </>
        }
      >
        <div className="space-y-3 text-sm text-slate-600">
          <p>Future occurrences will not run, and anything this schedule is showing now is removed from its screens. The history is kept.</p>
          <Field label="Reason (optional)">
            <TextInput value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} placeholder="e.g. Event postponed" />
          </Field>
        </div>
      </Dialog>
    </div>
  );
}
