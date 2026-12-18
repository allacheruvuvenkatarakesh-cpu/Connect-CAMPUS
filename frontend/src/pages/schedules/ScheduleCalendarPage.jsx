import { AlertTriangle, CalendarClock, CalendarDays, ChevronLeft, ChevronRight, CircleCheck, History, Plus, Radio, Siren } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { schedulesApi, screensApi } from '../../api/endpoints.js';
import { PERM } from '../../auth/permissions.js';
import { useAuth } from '../../auth/useAuth.js';
import { Card, StatCard } from '../../components/ui/Card.jsx';
import { EmptyState, ErrorState, LoadingState } from '../../components/ui/States.jsx';
import { useApi } from '../../hooks/useApi.js';
import { useLiveEvent } from '../../realtime/RealtimeContext.js';
import {
  RUN_STATUS,
  SEVERITY,
  addDays,
  addMonths,
  eventOnDay,
  formatDay,
  monthGrid,
  monthLabel,
  timeOf,
  todayYmd,
  weekStart,
} from '../../schedules/scheduleMeta.js';
import { formatDateTime } from '../../utils/format.js';

/**
 * SCHEDULE MANAGEMENT DASHBOARD + CALENDAR  —  /schedules
 * Month / week / day calendar of every occurrence (and emergency alerts on top), plus the
 * Upcoming, Active, Expired and Failed lists. Times are college time (Asia/Kolkata by default).
 * Mobile-first: on phones the month view is a compact grid with dots and the selected day's
 * agenda below it.
 */
const VIEWS = [
  { id: 'month', label: 'Month' },
  { id: 'week', label: 'Week' },
  { id: 'day', label: 'Day' },
  { id: 'lists', label: 'Lists' },
];

function rangeFor(view, anchor) {
  if (view === 'month') {
    const grid = monthGrid(anchor);
    return { from: grid[0], to: grid[41] };
  }
  if (view === 'week') {
    const from = weekStart(anchor);
    return { from, to: addDays(from, 6) };
  }
  return { from: anchor, to: anchor };
}

export function RunBadge({ status }) {
  const m = RUN_STATUS[status] || RUN_STATUS.upcoming;
  return <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ring-inset ${m.cls}`}>{m.label}</span>;
}

function EventRow({ ev }) {
  const navigate = useNavigate();
  const emergency = ev.kind === 'emergency';
  const sev = emergency ? SEVERITY[ev.severity] : null;
  return (
    <button
      type="button"
      onClick={() => navigate(emergency ? `/emergency/${ev.alertId}` : `/schedules/${ev.scheduleId}`)}
      className={`flex w-full items-start gap-3 rounded-xl px-3 py-2 text-left ring-1 transition hover:bg-slate-50 ${emergency ? 'ring-red-200' : 'ring-slate-200'}`}
    >
      <div className="w-14 shrink-0 text-xs tabular-nums text-slate-500">
        <p className="font-semibold text-slate-800">{timeOf(ev.start)}</p>
        <p>{timeOf(ev.end)}</p>
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-1.5">
          {emergency && <span className={`rounded px-1.5 py-0.5 text-[10px] font-bold uppercase ${sev.cls}`}>{sev.label}</span>}
          <p className="truncate text-sm font-medium text-slate-900">{ev.title}</p>
        </div>
        <p className="truncate text-xs text-slate-500">
          {ev.screens.map((s) => s.name).join(', ')}
          {ev.recurrenceLabel ? ` · ${ev.recurrenceLabel}` : ''}
          {ev.conflictPolicy === 'priority' ? ` · priority ${ev.priority}` : ''}
        </p>
      </div>
      <RunBadge status={emergency ? (ev.status === 'active' ? 'active' : ev.status === 'cancelled' ? 'cancelled' : ev.status === 'expired' ? 'expired' : 'upcoming') : ev.status} />
    </button>
  );
}

function DayAgenda({ ymd, events }) {
  const list = events.filter((e) => eventOnDay(e, ymd));
  return (
    <div className="space-y-2">
      <p className="text-sm font-semibold text-slate-700">{formatDay(ymd, { weekday: 'long', day: 'numeric', month: 'long' })}</p>
      {list.length === 0 ? <p className="text-sm text-slate-500">Nothing scheduled.</p> : list.map((ev, i) => <EventRow key={`${ev.scheduleId || ev.alertId}-${i}`} ev={ev} />)}
    </div>
  );
}

function MonthView({ anchor, events, selected, onSelect }) {
  const grid = monthGrid(anchor);
  const month = anchor.slice(0, 7);
  const today = todayYmd();
  return (
    <div>
      <div className="grid grid-cols-7 text-center text-[11px] font-semibold uppercase tracking-wide text-slate-400">
        {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => (
          <div key={d} className="py-1">{d}</div>
        ))}
      </div>
      <div className="grid grid-cols-7 gap-px overflow-hidden rounded-xl bg-slate-200 ring-1 ring-slate-200">
        {grid.map((ymd) => {
          const dayEvents = events.filter((e) => eventOnDay(e, ymd));
          const outside = ymd.slice(0, 7) !== month;
          const isSel = ymd === selected;
          return (
            <button
              key={ymd}
              type="button"
              onClick={() => onSelect(ymd)}
              className={`flex min-h-14 flex-col items-stretch bg-white p-1 text-left sm:min-h-24 ${outside ? 'opacity-40' : ''} ${isSel ? 'ring-2 ring-inset ring-navy-500' : ''}`}
              aria-label={`${formatDay(ymd, { day: 'numeric', month: 'long' })}: ${dayEvents.length} item(s)`}
            >
              <span className={`mx-auto flex h-6 w-6 items-center justify-center rounded-full text-xs sm:mx-0 ${ymd === today ? 'bg-navy-900 font-bold text-white' : 'text-slate-700'}`}>{Number(ymd.slice(8))}</span>
              {/* phones: dots */}
              <span className="mt-1 flex flex-wrap justify-center gap-0.5 sm:hidden">
                {dayEvents.slice(0, 4).map((e, i) => (
                  <span key={i} className={`h-1.5 w-1.5 rounded-full ${e.kind === 'emergency' ? 'bg-red-600' : (RUN_STATUS[e.status] || RUN_STATUS.upcoming).dot}`} />
                ))}
              </span>
              {/* larger screens: titles */}
              <span className="mt-1 hidden space-y-0.5 sm:block">
                {dayEvents.slice(0, 3).map((e, i) => (
                  <span key={i} className={`block truncate rounded px-1 text-[10px] ${e.kind === 'emergency' ? 'bg-red-600 font-semibold text-white' : 'bg-navy-50 text-navy-800'}`}>
                    {timeOf(e.start)} {e.title}
                  </span>
                ))}
                {dayEvents.length > 3 && <span className="block text-[10px] text-slate-500">+{dayEvents.length - 3} more</span>}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function WeekView({ anchor, events }) {
  const from = weekStart(anchor);
  const days = Array.from({ length: 7 }, (_, i) => addDays(from, i));
  return (
    <div className="grid gap-3 md:grid-cols-7 md:gap-2">
      {days.map((ymd) => {
        const list = events.filter((e) => eventOnDay(e, ymd));
        return (
          <div key={ymd} className={`rounded-xl p-2 ring-1 ${ymd === todayYmd() ? 'bg-navy-50/60 ring-navy-200' : 'ring-slate-200'}`}>
            <p className="mb-1.5 text-xs font-semibold text-slate-600">{formatDay(ymd)}</p>
            <div className="space-y-1.5">
              {list.length === 0 && <p className="text-xs text-slate-400">—</p>}
              {list.map((e, i) => (
                <Link
                  key={i}
                  to={e.kind === 'emergency' ? `/emergency/${e.alertId}` : `/schedules/${e.scheduleId}`}
                  className={`block rounded-lg px-2 py-1 text-xs ${e.kind === 'emergency' ? 'bg-red-600 text-white' : 'bg-white ring-1 ring-slate-200 hover:bg-slate-50'}`}
                >
                  <span className="block font-semibold tabular-nums">{timeOf(e.start)}–{timeOf(e.end)}</span>
                  <span className="block truncate">{e.title}</span>
                  {e.kind !== 'emergency' && <RunBadge status={e.status} />}
                </Link>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}

function RunList({ title, icon: Icon, runs, empty }) {
  return (
    <Card title={<span className="inline-flex items-center gap-1.5"><Icon className="h-4 w-4" aria-hidden />{title}</span>}>
      {runs.length === 0 && <p className="text-sm text-slate-500">{empty}</p>}
      <ul className="divide-y divide-slate-100">
        {runs.map((r) => (
          <li key={r._id} className="py-2">
            <Link to={`/schedules/${r.schedule}`} className="flex items-start justify-between gap-2 text-sm">
              <span className="min-w-0">
                <span className="block truncate font-medium text-slate-900">{r.announcementTitle || 'Scheduled announcement'}</span>
                <span className="block text-xs text-slate-500">{formatDateTime(r.start)} → {timeOf(r.end)}</span>
                {r.error && <span className="block text-xs text-red-700">{r.errorCode ? `${r.errorCode}: ` : ''}{r.error}</span>}
              </span>
              <RunBadge status={r.status} />
            </Link>
          </li>
        ))}
      </ul>
    </Card>
  );
}

export default function ScheduleCalendarPage() {
  const { can } = useAuth();
  const [view, setView] = useState('month');
  const [anchor, setAnchor] = useState(todayYmd());
  const [selected, setSelected] = useState(todayYmd());
  const [screen, setScreen] = useState('');
  const range = useMemo(() => rangeFor(view === 'lists' ? 'month' : view, anchor), [view, anchor]);

  const dash = useApi((opts) => schedulesApi.dashboard(opts), [], { pollMs: 60000 });
  const cal = useApi((opts) => schedulesApi.calendar({ ...range, screen: screen || undefined }, opts), [range.from, range.to, screen]);
  const screens = useApi((opts) => screensApi.list({ limit: 100 }, opts), []);
  useLiveEvent(['schedule:created', 'schedule:updated', 'schedule:activated', 'schedule:expired', 'schedule:failed', 'schedule:cancelled', 'emergency:published', 'emergency:expired', 'emergency:cancelled'], () => {
    dash.reload();
    cal.reload();
  });

  const move = (dir) => {
    if (view === 'month' || view === 'lists') setAnchor(addMonths(anchor, dir));
    else if (view === 'week') setAnchor(addDays(anchor, 7 * dir));
    else {
      setAnchor(addDays(anchor, dir));
      setSelected(addDays(anchor, dir));
    }
  };
  const heading = view === 'week' ? `${formatDay(weekStart(anchor))} – ${formatDay(addDays(weekStart(anchor), 6))}` : view === 'day' ? formatDay(anchor, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }) : monthLabel(anchor);
  const events = cal.data?.events || [];
  const c = dash.data?.counts;

  return (
    <div className="space-y-4 pb-20 md:pb-0">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900 sm:text-2xl">Schedules</h1>
          <p className="text-sm text-slate-500">Automatic display times for approved announcements · college time ({cal.data?.timezone || 'Asia/Kolkata'})</p>
        </div>
        {can(PERM.SCHEDULES_MANAGE) && (
          <Link to="/schedules/new" className="inline-flex items-center gap-1.5 rounded-lg bg-navy-900 px-3 py-2.5 text-sm font-medium text-white hover:bg-navy-800">
            <Plus className="h-4 w-4" aria-hidden /> New schedule
          </Link>
        )}
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatCard label="Upcoming" value={c?.upcoming ?? '—'} icon={CalendarClock} hint="schedules waiting" />
        <StatCard label="Active now" value={c?.active ?? '—'} icon={Radio} tone="green" hint="occurrences live" />
        <StatCard label="Expired" value={c?.expired7d ?? '—'} icon={CircleCheck} tone="slate" hint="last 7 days" />
        <StatCard label="Failed" value={c?.failed30d ?? '—'} icon={AlertTriangle} tone="red" hint="last 30 days" />
      </div>

      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex gap-1 overflow-x-auto rounded-lg bg-white p-1 ring-1 ring-slate-200" role="tablist" aria-label="Calendar view">
          {VIEWS.map((v) => (
            <button key={v.id} type="button" role="tab" aria-selected={view === v.id} onClick={() => setView(v.id)} className={`whitespace-nowrap rounded-md px-3 py-1.5 text-sm font-medium ${view === v.id ? 'bg-navy-900 text-white' : 'text-slate-600 hover:bg-slate-100'}`}>
              {v.label}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-2">
          <select value={screen} onChange={(e) => setScreen(e.target.value)} className="min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm sm:w-48 sm:flex-none" aria-label="Filter by screen">
            <option value="">All screens</option>
            {(screens.data || []).map((s) => <option key={s._id} value={s._id}>{s.name}</option>)}
          </select>
          {view !== 'lists' && (
            <>
              <button type="button" onClick={() => move(-1)} className="rounded-lg bg-white p-2 ring-1 ring-slate-200" aria-label="Previous"><ChevronLeft className="h-4 w-4" /></button>
              <button type="button" onClick={() => { setAnchor(todayYmd()); setSelected(todayYmd()); }} className="rounded-lg bg-white px-3 py-2 text-sm ring-1 ring-slate-200">Today</button>
              <button type="button" onClick={() => move(1)} className="rounded-lg bg-white p-2 ring-1 ring-slate-200" aria-label="Next"><ChevronRight className="h-4 w-4" /></button>
            </>
          )}
        </div>
      </div>

      {view !== 'lists' && (
        <Card title={<span className="inline-flex items-center gap-1.5"><CalendarDays className="h-4 w-4" aria-hidden />{heading}</span>}>
          {cal.loading && <LoadingState label="Loading calendar…" />}
          {cal.error && <ErrorState error={cal.error} onRetry={cal.reload} />}
          {cal.data && view === 'month' && (
            <div className="grid gap-4 lg:grid-cols-3">
              <div className="lg:col-span-2"><MonthView anchor={anchor} events={events} selected={selected} onSelect={setSelected} /></div>
              <DayAgenda ymd={selected} events={events} />
            </div>
          )}
          {cal.data && view === 'week' && <WeekView anchor={anchor} events={events} />}
          {cal.data && view === 'day' && <DayAgenda ymd={anchor} events={events} />}
          {cal.data && events.some((e) => e.kind === 'emergency') && (
            <p className="mt-3 flex items-center gap-1.5 text-xs text-red-700"><Siren className="h-3.5 w-3.5" aria-hidden /> Red items are emergency alerts — they take over their screens while live; schedules resume afterwards.</p>
          )}
        </Card>
      )}

      {view === 'lists' && (
        <>
          {dash.loading && <LoadingState />}
          {dash.error && <ErrorState error={dash.error} onRetry={dash.reload} />}
          {dash.data && (
            <div className="grid gap-4 lg:grid-cols-2">
              <Card title={<span className="inline-flex items-center gap-1.5"><CalendarClock className="h-4 w-4" aria-hidden />Upcoming</span>}>
                {dash.data.upcoming.length === 0 && <EmptyState title="Nothing upcoming" description="Schedule an approved announcement to see it here." />}
                <ul className="divide-y divide-slate-100">
                  {dash.data.upcoming.map((sch) => (
                    <li key={sch._id} className="py-2">
                      <Link to={`/schedules/${sch._id}`} className="block text-sm">
                        <span className="block truncate font-medium text-slate-900">{sch.announcement.title}</span>
                        <span className="block text-xs text-slate-500">Next: {formatDateTime(sch.nextOccurrence?.start)} · {sch.recurrenceLabel}</span>
                        <span className="block truncate text-xs text-slate-400">{sch.screens.map((x) => x.name).join(', ')}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </Card>
              <RunList title="Active" icon={Radio} runs={dash.data.active} empty="Nothing is running right now." />
              <RunList title="Failed (30 days)" icon={AlertTriangle} runs={dash.data.failed} empty="No failed occurrences." />
              <RunList title="Expired / missed (7 days)" icon={History} runs={dash.data.expired} empty="Nothing finished in the last week." />
            </div>
          )}
        </>
      )}
    </div>
  );
}
