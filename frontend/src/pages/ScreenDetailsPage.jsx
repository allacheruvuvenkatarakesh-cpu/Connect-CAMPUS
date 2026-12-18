import { ArrowLeft, Copy, ExternalLink, History, Info, KeyRound, MonitorPlay, Pencil, RotateCcw, Send, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { displayApi, screensApi } from '../api/endpoints.js';
import { PERM } from '../auth/permissions.js';
import { useAuth } from '../auth/useAuth.js';
import DeliveryBadge from '../components/led/DeliveryBadge.jsx';
import LedDisplay from '../components/led/LedDisplay.jsx';
import { Card } from '../components/ui/Card.jsx';
import Dialog from '../components/ui/Dialog.jsx';
import { Button } from '../components/ui/Form.jsx';
import { ErrorState, LoadingState } from '../components/ui/States.jsx';
import StatusBadge from '../components/ui/StatusBadge.jsx';
import { useToast } from '../components/ui/ToastContext.js';
import { CONNECTION_TYPES, SCREEN_TYPES, labelOf } from '../display/displayMeta.js';
import { useApi } from '../hooks/useApi.js';
import { useLiveEvent } from '../realtime/RealtimeContext.js';
import { absoluteMediaUrl } from '../realtime/socketUrl.js';
import { formatWindow } from '../utils/datetime.js';
import { formatDateTime, humanize, timeAgo } from '../utils/format.js';

function Row({ label, children }) {
  return (
    <div className="flex items-start justify-between gap-4 py-2 text-sm">
      <dt className="text-slate-500">{label}</dt>
      <dd className="text-right font-medium text-slate-800">{children || '—'}</dd>
    </div>
  );
}

const RETRYABLE = new Set(['failed', 'unknown']);

export default function ScreenDetailsPage() {
  const { id } = useParams();
  const { can } = useAuth();
  const toast = useToast();
  const screen = useApi((opts) => screensApi.get(id, opts), [id]);
  const status = useApi((opts) => screensApi.status(id, opts), [id], { pollMs: 15000 });
  const [busy, setBusy] = useState('');
  const [newKey, setNewKey] = useState(null);
  const [confirmRemove, setConfirmRemove] = useState(null);

  useLiveEvent(['screen:online', 'screen:offline', 'screen:status', 'delivery:update', 'gateway:status'], (payload) => {
    const sid = payload?.screenId || payload?.screen?._id;
    if (!sid || sid === id) {
      screen.reload();
      status.reload();
    }
  });

  if (screen.loading) return <LoadingState label="Loading screen…" />;
  if (screen.error) {
    return (
      <div className="space-y-4">
        <BackLink />
        <ErrorState error={screen.error} onRetry={screen.reload} />
      </div>
    );
  }

  const s = screen.data;
  const st = status.data;
  const tz = s.campus?.timezone;
  const canManage = can(PERM.SCREENS_MANAGE);
  const canPublish = can(PERM.ANN_PUBLISH);
  const fullDisplayUrl = `${window.location.origin}${s.displayUrl}`;

  const run = async (label, fn, okMsg) => {
    setBusy(label);
    try {
      const r = await fn();
      if (okMsg) toast.success(okMsg);
      screen.reload();
      status.reload();
      return r;
    } catch (err) {
      toast.error(err.message);
      return null;
    } finally {
      setBusy('');
    }
  };

  const issueKey = async () => {
    const r = await run('key', () => screensApi.issueDisplayKey(id));
    if (r) setNewKey(r.data.key);
  };
  const copy = (text) => navigator.clipboard?.writeText(text).then(() => toast.success('Copied.'), () => toast.error('Copy failed — select and copy manually.'));

  return (
    <div className="space-y-4 pb-20 md:pb-0">
      <BackLink />
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900 sm:text-2xl">{s.name}</h1>
          <p className="text-sm text-slate-500">
            {s.code} · {labelOf(SCREEN_TYPES, s.screenType)} · {s.displayUrl}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {s.isDemo && <StatusBadge status="demo" label="Demo record" />}
          <StatusBadge status={s.integrationMode} />
          {s.displayStatus !== 'active' && <StatusBadge status="connecting" label={humanize(s.displayStatus)} />}
          <StatusBadge status={st?.connectionStatus || s.connectionStatus} />
        </div>
      </div>

      <p className="flex items-start gap-2 rounded-xl bg-navy-50 px-4 py-3 text-sm text-navy-800 ring-1 ring-navy-100">
        <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
        {st?.note || s.statusNote}
      </p>

      <div className="flex flex-wrap gap-2 text-sm">
        {s.integrationMode === 'simulated' && (
          <a href={s.displayUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 rounded-lg bg-navy-900 px-4 py-2 font-medium text-white hover:bg-navy-800">
            <MonitorPlay className="h-4 w-4" aria-hidden /> Open simulated display <ExternalLink className="h-3.5 w-3.5 opacity-70" aria-hidden />
          </a>
        )}
        {canPublish && s.displayStatus === 'active' && (
          <Link to={`/screens/control?screens=${s._id}`} className="inline-flex items-center gap-2 rounded-lg bg-white px-4 py-2 font-medium text-slate-700 ring-1 ring-slate-200 hover:bg-slate-50">
            <Send className="h-4 w-4" aria-hidden /> Publish to this screen
          </Link>
        )}
        {can(PERM.SCREENS_MONITOR) && (
          <Link to={`/screens/history?screen=${s._id}`} className="inline-flex items-center gap-2 rounded-lg bg-white px-4 py-2 font-medium text-slate-700 ring-1 ring-slate-200 hover:bg-slate-50">
            <History className="h-4 w-4" aria-hidden /> Display history
          </Link>
        )}
        {canManage && (
          <Link to={`/screens/${s._id}/edit`} className="inline-flex items-center gap-2 rounded-lg bg-white px-4 py-2 font-medium text-slate-700 ring-1 ring-slate-200 hover:bg-slate-50">
            <Pencil className="h-4 w-4" aria-hidden /> Edit screen
          </Link>
        )}
      </div>

      <Card title={`Content on this screen (${s.activeContent?.length || 0})`}>
        {!s.activeContent?.length && <p className="text-sm text-slate-500">Nothing published. The display shows the idle clock.</p>}
        <ul className="divide-y divide-slate-100">
          {(s.activeContent || []).map((c) => (
            <li key={c.id} className="flex flex-col gap-3 py-3 sm:flex-row sm:items-center">
              <div className="w-full shrink-0 overflow-hidden rounded-lg bg-slate-900 p-1 sm:w-48">
                <LedDisplay item={{ ...c, media: c.media ? { ...c.media, url: absoluteMediaUrl(c.media.url) } : null }} dimensions={s.dimensions} />
              </div>
              <div className="min-w-0 flex-1 text-sm">
                <div className="flex flex-wrap items-center gap-1.5">
                  <Link to={`/announcements/${c.announcementId}`} className="font-medium text-slate-900 hover:underline">{c.title}</Link>
                  {c.isEmergency && <span className="rounded bg-red-600 px-1.5 text-[10px] font-bold uppercase text-white">Emergency</span>}
                  <span className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${c.playingNow ? 'bg-emerald-50 text-emerald-700' : 'bg-violet-50 text-violet-700'}`}>{c.playingNow ? 'Playing now' : 'Upcoming'}</span>
                </div>
                <p className="text-xs text-slate-500">{humanize(c.contentType)} · {formatWindow(c.startAt, c.endAt)}</p>
              </div>
              {canPublish && (
                <Button variant="secondary" className="!px-3 !py-1.5" onClick={() => setConfirmRemove(c)} disabled={Boolean(busy)}>
                  <Trash2 className="h-4 w-4" aria-hidden /> Remove
                </Button>
              )}
            </li>
          ))}
        </ul>
      </Card>

      <Card title="Recent deliveries" action={can(PERM.SCREENS_MONITOR) && <Link to={`/screens/history?screen=${s._id}`} className="text-xs font-medium text-navy-700 hover:underline">View all</Link>}>
        {!s.recentDeliveries?.length && <p className="text-sm text-slate-500">No publishing attempts yet.</p>}
        <ul className="divide-y divide-slate-100">
          {(s.recentDeliveries || []).map((d) => (
            <li key={d._id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
              <div className="min-w-0">
                <p className="truncate font-medium text-slate-800">{d.announcement?.title}</p>
                <p className="text-xs text-slate-500">
                  {formatDateTime(d.createdAt, tz)} · {d.initiatedBy?.name || 'system'}
                  {d.errorMessage ? ` · ${d.errorMessage}` : ''}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <DeliveryBadge state={d.state} label={d.stateLabel} isSimulated={d.isSimulated} />
                {canPublish && RETRYABLE.has(d.state) && (
                  <button type="button" onClick={() => run('retry', () => displayApi.retry(d._id), 'Retry started.')} disabled={Boolean(busy)} className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-navy-700 ring-1 ring-navy-200 hover:bg-navy-50">
                    <RotateCcw className="h-3 w-3" aria-hidden /> Retry
                  </button>
                )}
              </div>
            </li>
          ))}
        </ul>
      </Card>

      <div className="grid gap-4 md:grid-cols-2">
        <Card title="Location">
          <dl className="divide-y divide-slate-100">
            <Row label="Campus">{s.campus?.name}</Row>
            <Row label="Building">{s.building}</Row>
            <Row label="Location">{s.location}</Row>
            <Row label="Departments">{s.departments?.map((d) => d.code).join(', ')}</Row>
          </dl>
        </Card>

        <Card title="Connectivity">
          {status.error && <ErrorState error={status.error} onRetry={status.reload} />}
          <dl className="divide-y divide-slate-100">
            <Row label="Integration mode">{humanize(s.integrationMode)}</Row>
            <Row label="Last heartbeat">{st?.lastHeartbeatAt ? `${timeAgo(st.lastHeartbeatAt)} (${formatDateTime(st.lastHeartbeatAt, tz)})` : 'Never'}</Row>
            <Row label="Last disconnect">{st?.lastDisconnectAt ? formatDateTime(st.lastDisconnectAt, tz) : '—'}</Row>
            {s.integrationMode === 'simulated' && <Row label="Open display pages">{String(st?.liveReceivers ?? 0)}</Row>}
            <Row label="Last content update">{formatDateTime(st?.lastContentUpdateAt, tz)}</Row>
            <Row label="Last confirmed delivery">{formatDateTime(st?.lastSuccessfulDeliveryAt, tz)}</Row>
            <Row label="Gateway">{st?.gateway ? `${st.gateway.name} (${st.gateway.isSimulated ? 'simulated' : st.gateway.status})` : 'None'}</Row>
            <Row label="Display confirmation">{st?.displayConfirmationSupported ? 'Supported' : 'Not supported'}</Row>
          </dl>
        </Card>

        <Card title="Panel">
          <dl className="divide-y divide-slate-100">
            <Row label="Resolution">{s.dimensions && `${s.dimensions.widthPx} × ${s.dimensions.heightPx} px`}</Row>
            <Row label="Pixel pitch">{s.dimensions?.pixelPitchMm ? `${s.dimensions.pixelPitchMm} mm` : null}</Row>
            <Row label="Orientation">{humanize(s.orientation)}</Row>
            <Row label="Capabilities">
              {Object.entries(s.capabilities || {})
                .filter(([, v]) => v)
                .map(([k]) => humanize(k))
                .join(', ')}
            </Row>
          </dl>
        </Card>

        <Card title="Controller">
          <dl className="divide-y divide-slate-100">
            <Row label="Brand">{humanize(s.controller?.brand)}</Row>
            <Row label="Model">{s.controller?.model}</Row>
            <Row label="Protocol">{humanize(s.controller?.protocol)}</Row>
            <Row label="Connection">{labelOf(CONNECTION_TYPES, s.controller?.connectionType)}</Row>
            <Row label="Notes">{s.controller?.notes}</Row>
          </dl>
        </Card>
      </div>

      {canManage && (
        <Card title="Display page access">
          <div className="space-y-2 text-sm text-slate-600">
            <p>
              {s.hasDisplayKey
                ? 'This display page needs a key. Pages opened without it are refused.'
                : 'Anyone with the link can open this display page (it only shows approved, published content).'}
            </p>
            <div className="flex flex-wrap gap-2">
              <Button variant="secondary" onClick={issueKey} loading={busy === 'key'} disabled={Boolean(busy)}>
                <KeyRound className="h-4 w-4" aria-hidden /> {s.hasDisplayKey ? 'Replace key' : 'Require a key'}
              </Button>
              {s.hasDisplayKey && (
                <Button variant="ghost" onClick={() => run('unkey', () => screensApi.removeDisplayKey(id), 'Key removed.')} disabled={Boolean(busy)}>
                  Remove key
                </Button>
              )}
            </div>
          </div>
        </Card>
      )}

      <Dialog open={Boolean(newKey)} title="Display key created" onClose={() => setNewKey(null)} footer={<Button onClick={() => setNewKey(null)}>Done</Button>}>
        <div className="space-y-3 text-sm">
          <p className="font-medium text-amber-800">Copy this link now — the key is not shown again. Display pages already open were disconnected and must use the new link.</p>
          <code className="block break-all rounded-lg bg-slate-100 p-3 text-xs">{`${fullDisplayUrl}?key=${newKey}`}</code>
          <Button variant="secondary" onClick={() => copy(`${fullDisplayUrl}?key=${newKey}`)}>
            <Copy className="h-4 w-4" aria-hidden /> Copy link
          </Button>
        </div>
      </Dialog>

      <Dialog
        open={Boolean(confirmRemove)}
        title="Remove from this screen?"
        onClose={() => setConfirmRemove(null)}
        footer={
          <>
            <Button variant="secondary" onClick={() => setConfirmRemove(null)}>Cancel</Button>
            <Button
              variant="danger"
              loading={busy === 'remove'}
              onClick={async () => {
                await run('remove', () => displayApi.removeContent(confirmRemove.id), 'Removed from the screen.');
                setConfirmRemove(null);
              }}
            >
              Remove
            </Button>
          </>
        }
      >
        <p className="text-sm text-slate-600">
          “{confirmRemove?.title}” stops showing on {s.name}. The announcement itself and its history are kept.
        </p>
      </Dialog>
    </div>
  );
}

function BackLink() {
  return (
    <Link to="/screens" className="inline-flex items-center gap-1 text-sm font-medium text-navy-700 hover:underline">
      <ArrowLeft className="h-4 w-4" aria-hidden /> All screens
    </Link>
  );
}
