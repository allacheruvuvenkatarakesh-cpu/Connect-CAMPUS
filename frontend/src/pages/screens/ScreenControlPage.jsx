import { AlertTriangle, ArrowLeft, Info, RotateCcw, Send } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { announcementsApi, displayApi } from '../../api/endpoints.js';
import LedPreview from '../../components/announcements/LedPreview.jsx';
import { AnnouncementStatusBadge } from '../../components/announcements/AnnouncementBadges.jsx';
import DeliveryBadge from '../../components/led/DeliveryBadge.jsx';
import { Card } from '../../components/ui/Card.jsx';
import { Button, Notice } from '../../components/ui/Form.jsx';
import { EmptyState, ErrorState, LoadingState } from '../../components/ui/States.jsx';
import StatusBadge from '../../components/ui/StatusBadge.jsx';
import { useToast } from '../../components/ui/ToastContext.js';
import { useApi } from '../../hooks/useApi.js';
import { useLiveEvent } from '../../realtime/RealtimeContext.js';
import { formatWindow } from '../../utils/datetime.js';
import { humanize } from '../../utils/format.js';

/**
 * MULTIPLE SCREEN CONTROL  —  /screens/control?screens=id1,id2&announcement=id   (LED Operator)
 * 1. pick an APPROVED announcement  2. pick screens among the ones the Principal approved for it
 * 3. publish  4. watch each screen's delivery state change live (from acknowledgements).
 * "Published" here means the request was accepted; each row shows what each screen actually reported.
 */
const PUBLISHABLE = 'approved,scheduled,published';
const RETRYABLE = new Set(['failed', 'unknown']);

export default function ScreenControlPage() {
  const toast = useToast();
  const [params] = useSearchParams();
  const requested = useMemo(() => (params.get('screens') || '').split(',').filter(Boolean), [params]);
  const [annId, setAnnId] = useState(params.get('announcement') || '');
  const [selected, setSelected] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [deliveries, setDeliveries] = useState([]);

  const list = useApi((opts) => announcementsApi.list({ status: PUBLISHABLE, limit: 50, sort: 'start_asc' }, opts), []);
  const ann = useApi((opts) => (annId ? announcementsApi.get(annId, opts) : Promise.resolve({ data: null })), [annId]);

  const targets = useMemo(() => ann.data?.targetScreens || [], [ann.data]);
  const notAllowed = requested.filter((id) => targets.length && !targets.some((t) => t._id === id));

  // Pre-select screens requested from the dashboard that are approved targets (else all targets).
  useEffect(() => {
    if (!ann.data) return;
    const allowed = targets.filter((t) => t.displayStatus !== 'maintenance' && t.displayStatus !== 'disabled').map((t) => t._id);
    const pre = requested.length ? allowed.filter((id) => requested.includes(id)) : allowed;
    setSelected(pre);
    setDeliveries([]);
    setError('');
  }, [ann.data, targets, requested]);

  // Live delivery progress for the rows on this page.
  useLiveEvent('delivery:update', (dto) => {
    setDeliveries((rows) => rows.map((r) => (r._id === dto._id ? { ...r, ...dto } : r)));
  });

  const toggle = (id) => setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));

  const publish = async () => {
    setError('');
    setBusy(true);
    try {
      const { data } = await displayApi.publish(annId, selected);
      setDeliveries(data.deliveries || []);
      toast.success(`Sent to ${data.deliveries?.length || 0} screen(s). Watch the delivery states below.`);
      list.reload();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const retry = async (d) => {
    try {
      const { data } = await displayApi.retry(d._id);
      setDeliveries((rows) => rows.map((r) => (r._id === d._id ? data : r)));
    } catch (err) {
      toast.error(err.message);
    }
  };

  const a = ann.data;

  return (
    <div className="space-y-4 pb-20 md:pb-0">
      <Link to="/screens" className="inline-flex items-center gap-1 text-sm font-medium text-navy-700 hover:underline">
        <ArrowLeft className="h-4 w-4" aria-hidden /> LED screens
      </Link>
      <div>
        <h1 className="text-xl font-bold text-slate-900 sm:text-2xl">Multiple Screen Control</h1>
        <p className="text-sm text-slate-500">Publish an approved announcement to several screens at once</p>
      </div>

      <div className="grid gap-4 lg:grid-cols-5">
        <div className="space-y-4 lg:col-span-2">
          <Card title="1. Approved announcement">
            {list.loading && <LoadingState label="Loading approved announcements…" />}
            {list.error && <ErrorState error={list.error} onRetry={list.reload} />}
            {list.data?.length === 0 && <EmptyState title="Nothing approved yet" description="Announcements appear here after the Principal approves them." />}
            {list.data?.length > 0 && (
              <ul className="max-h-96 space-y-1.5 overflow-y-auto">
                {list.data.map((x) => (
                  <li key={x._id}>
                    <label className={`flex cursor-pointer items-start gap-2 rounded-lg px-3 py-2 text-sm ring-1 ${annId === x._id ? 'bg-navy-50 ring-navy-300' : 'ring-slate-200 hover:bg-slate-50'}`}>
                      <input type="radio" name="ann" className="mt-1" checked={annId === x._id} onChange={() => setAnnId(x._id)} />
                      <span className="min-w-0 flex-1">
                        <span className="flex flex-wrap items-center gap-1.5">
                          <span className="truncate font-medium text-slate-900">{x.title}</span>
                          <AnnouncementStatusBadge status={x.status} />
                          {x.isEmergency && <span className="rounded bg-red-600 px-1.5 text-[10px] font-bold uppercase text-white">Emergency</span>}
                        </span>
                        <span className="block text-xs text-slate-500">{humanize(x.contentType)} · {formatWindow(x.startAt, x.endAt)}</span>
                      </span>
                    </label>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>

        <div className="space-y-4 lg:col-span-3">
          {!annId && <EmptyState title="Choose an announcement" description="Only approved announcements can be published." />}
          {annId && ann.loading && <LoadingState label="Loading announcement…" />}
          {ann.error && <ErrorState error={ann.error} onRetry={ann.reload} />}
          {a && (
            <>
              <Card title="Preview">
                <LedPreview item={a} screens={targets.filter((t) => selected.includes(t._id))} />
              </Card>

              <Card title="2. Screens (approved for this announcement)">
                {notAllowed.length > 0 && (
                  <p className="mb-3 flex items-start gap-2 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900 ring-1 ring-amber-200">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
                    {notAllowed.length} screen(s) you selected were not approved for this announcement and are not listed. The Principal approves the target screens.
                  </p>
                )}
                {targets.length === 0 && <p className="text-sm text-slate-500">This announcement has no target screens.</p>}
                <ul className="grid gap-2 sm:grid-cols-2">
                  {targets.map((t) => {
                    const blocked = t.displayStatus === 'maintenance' || t.displayStatus === 'disabled';
                    return (
                      <li key={t._id}>
                        <label className={`flex items-center gap-2 rounded-lg px-3 py-2 text-sm ring-1 ${blocked ? 'cursor-not-allowed opacity-60 ring-slate-200' : 'cursor-pointer ring-slate-200 has-[:checked]:bg-navy-50 has-[:checked]:ring-navy-300'}`}>
                          <input type="checkbox" checked={selected.includes(t._id)} disabled={blocked} onChange={() => toggle(t._id)} />
                          <span className="min-w-0 flex-1 truncate">{t.name}</span>
                          {blocked ? <StatusBadge status="connecting" label={humanize(t.displayStatus)} /> : t.integrationMode && <StatusBadge status={t.integrationMode} />}
                        </label>
                      </li>
                    );
                  })}
                </ul>
                <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs text-slate-500">{selected.length} selected</span>
                  <Button onClick={publish} loading={busy} disabled={!selected.length || busy}>
                    <Send className="h-4 w-4" aria-hidden /> {a.status === 'published' || a.status === 'scheduled' ? 'Publish again' : 'Publish'} to {selected.length} screen(s)
                  </Button>
                </div>
                <div className="mt-3"><Notice type="error" onClose={error ? () => setError('') : undefined}>{error}</Notice></div>
              </Card>

              {deliveries.length > 0 && (
                <Card title="3. Delivery status (live)">
                  <p className="mb-3 flex items-start gap-2 text-xs text-slate-500">
                    <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
                    States come from the gateway and display acknowledgements. “(simulated)” means a browser display page, not a physical LED.
                  </p>
                  <ul className="divide-y divide-slate-100">
                    {deliveries.map((d) => (
                      <li key={d._id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
                        <div className="min-w-0">
                          <Link to={`/screens/${d.screen?._id}`} className="font-medium text-slate-800 hover:underline">{d.screen?.name || 'Screen'}</Link>
                          {d.errorMessage && <p className="text-xs text-red-700">{d.errorCode ? `${d.errorCode}: ` : ''}{d.errorMessage}</p>}
                          {!d.errorMessage && d.history?.length > 0 && <p className="text-xs text-slate-500">{d.history[d.history.length - 1].detail}</p>}
                        </div>
                        <div className="flex items-center gap-2">
                          <DeliveryBadge state={d.state} label={d.stateLabel} isSimulated={d.isSimulated} />
                          {RETRYABLE.has(d.state) && (
                            <button type="button" onClick={() => retry(d)} className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-navy-700 ring-1 ring-navy-200 hover:bg-navy-50">
                              <RotateCcw className="h-3 w-3" aria-hidden /> Retry
                            </button>
                          )}
                        </div>
                      </li>
                    ))}
                  </ul>
                </Card>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
