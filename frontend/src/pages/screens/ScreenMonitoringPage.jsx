import { Activity, AlertTriangle, ArrowLeft, Copy, ImagePlus, KeyRound, MonitorPlay, Plus, Radio, Save, Wifi, WifiOff } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { displayApi, gatewaysApi, mediaApi, screensApi } from '../../api/endpoints.js';
import { PERM } from '../../auth/permissions.js';
import { useAuth } from '../../auth/useAuth.js';
import DeliveryBadge from '../../components/led/DeliveryBadge.jsx';
import { Card, StatCard } from '../../components/ui/Card.jsx';
import Dialog from '../../components/ui/Dialog.jsx';
import { Button, Field, TextInput } from '../../components/ui/Form.jsx';
import { ErrorState, LoadingState } from '../../components/ui/States.jsx';
import StatusBadge from '../../components/ui/StatusBadge.jsx';
import { useToast } from '../../components/ui/ToastContext.js';
import { DELIVERY_STATES } from '../../display/displayMeta.js';
import { useApi } from '../../hooks/useApi.js';
import { useLiveEvent, useRealtime } from '../../realtime/RealtimeContext.js';
import { absoluteMediaUrl } from '../../realtime/socketUrl.js';
import { formatDateTime, humanize, timeAgo } from '../../utils/format.js';

/**
 * SCREEN MONITORING  —  /screens/monitoring   (screens:monitor)
 * Live connectivity of every screen and gateway, last 24 h delivery outcomes, recent problems,
 * gateway registration/keys (Super Admin) and display branding (college name + logo).
 * Status comes from heartbeats and acknowledgements only — never assumed.
 */
function KeyDialog({ shown, onClose, toast }) {
  if (!shown) return null;
  const copy = () => navigator.clipboard?.writeText(shown.apiKey).then(() => toast.success('Copied.'), () => toast.error('Copy failed — select it manually.'));
  return (
    <Dialog open title={`Gateway key — ${shown.gateway.name}`} onClose={onClose} footer={<Button onClick={onClose}>Done</Button>}>
      <div className="space-y-3 text-sm">
        <p className="font-medium text-amber-800">Copy this key now — it is shown only once. Put it in the gateway agent's environment (GATEWAY_KEY), never in source code.</p>
        <dl className="space-y-1 text-xs">
          <div><dt className="inline text-slate-500">GATEWAY_ID=</dt><dd className="inline break-all font-mono">{String(shown.gateway._id)}</dd></div>
          <div><dt className="inline text-slate-500">GATEWAY_KEY=</dt><dd className="inline break-all font-mono">{shown.apiKey}</dd></div>
        </dl>
        <Button variant="secondary" onClick={copy}><Copy className="h-4 w-4" aria-hidden /> Copy key</Button>
      </div>
    </Dialog>
  );
}

function Branding({ toast }) {
  const branding = useApi((opts) => displayApi.branding(opts), []);
  const [name, setName] = useState(null);
  const [busy, setBusy] = useState('');
  useEffect(() => {
    if (branding.data && name === null) setName(branding.data.collegeName || '');
  }, [branding.data, name]);

  const save = async (body, label) => {
    setBusy(label);
    try {
      await displayApi.updateBranding(body);
      toast.success('Branding updated. Open displays refresh automatically.');
      branding.reload();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy('');
    }
  };

  const onLogo = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!/^image\/(png|jpeg|webp|gif)$/.test(file.type)) return toast.error('Choose a PNG, JPEG, WebP or GIF image.');
    if (file.size > 10 * 1024 * 1024) return toast.error('Logo must be under 10 MB.');
    setBusy('logo');
    try {
      const { data } = await mediaApi.upload(file, { purpose: 'logo' });
      await displayApi.updateBranding({ logoMediaId: data._id });
      toast.success('Logo updated.');
      branding.reload();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy('');
    }
  };

  return (
    <Card title="Display branding">
      {branding.loading && <LoadingState />}
      {branding.error && <ErrorState error={branding.error} onRetry={branding.reload} />}
      {branding.data && name !== null && (
        <div className="space-y-3">
          <Field label="College name (shown on idle displays)">
            <div className="flex gap-2">
              <TextInput value={name} onChange={(e) => setName(e.target.value)} maxLength={120} />
              <Button variant="secondary" loading={busy === 'name'} onClick={() => save({ collegeName: name.trim() }, 'name')}><Save className="h-4 w-4" aria-hidden /></Button>
            </div>
          </Field>
          <div className="flex flex-wrap items-center gap-3">
            {branding.data.logoUrl ? (
              <img src={absoluteMediaUrl(branding.data.logoUrl)} alt="College logo" className="h-14 w-auto rounded bg-slate-900 p-1" />
            ) : (
              <span className="text-xs text-slate-400">No logo yet</span>
            )}
            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-white px-3 py-2 text-sm font-medium text-slate-700 ring-1 ring-slate-200 hover:bg-slate-50">
              <ImagePlus className="h-4 w-4" aria-hidden /> {busy === 'logo' ? 'Uploading…' : 'Upload logo'}
              <input type="file" className="sr-only" accept="image/png,image/jpeg,image/webp,image/gif" onChange={onLogo} disabled={Boolean(busy)} />
            </label>
            {branding.data.logoUrl && (
              <Button variant="ghost" onClick={() => save({ logoMediaId: null }, 'nologo')} loading={busy === 'nologo'}>Remove logo</Button>
            )}
          </div>
        </div>
      )}
    </Card>
  );
}

export default function ScreenMonitoringPage() {
  const { can } = useAuth();
  const toast = useToast();
  const { connected } = useRealtime();
  const { data, error, loading, reload, refreshing } = useApi((opts) => screensApi.monitoring(opts), [], { pollMs: 30000 });
  const [registerOpen, setRegisterOpen] = useState(false);
  const [gwForm, setGwForm] = useState({ name: '', location: '' });
  const [gwBusy, setGwBusy] = useState('');
  const [shownKey, setShownKey] = useState(null);
  const canManage = can(PERM.SCREENS_MANAGE);

  useLiveEvent(['screen:online', 'screen:offline', 'screen:status', 'gateway:status', 'delivery:update'], () => reload());

  if (loading) return <LoadingState label="Loading monitoring…" />;
  if (error) return <ErrorState error={error} onRetry={reload} />;
  const { counts, screens, gateways, last24h, recentProblems, generatedAt } = data;

  const gwAction = async (label, fn, okMsg) => {
    setGwBusy(label);
    try {
      const { data: r } = await fn();
      if (r?.apiKey) setShownKey(r);
      if (okMsg) toast.success(okMsg);
      reload();
      return r;
    } catch (err) {
      toast.error(err.message);
      return null;
    } finally {
      setGwBusy('');
    }
  };

  const register = async (e) => {
    e.preventDefault();
    if (gwForm.name.trim().length < 2) return toast.error('Gateway name must be at least 2 characters.');
    const r = await gwAction('register', () => gatewaysApi.register({ name: gwForm.name.trim(), location: gwForm.location.trim() }), 'Gateway registered.');
    if (r) {
      setRegisterOpen(false);
      setGwForm({ name: '', location: '' });
    }
  };

  return (
    <div className="space-y-4 pb-20 md:pb-0">
      <Link to="/screens" className="inline-flex items-center gap-1 text-sm font-medium text-navy-700 hover:underline">
        <ArrowLeft className="h-4 w-4" aria-hidden /> LED screens
      </Link>
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h1 className="text-xl font-bold text-slate-900 sm:text-2xl">Screen Monitoring</h1>
          <p className="text-sm text-slate-500">Updated {timeAgo(generatedAt)}{refreshing ? ' · refreshing…' : ''}</p>
        </div>
        <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ring-1 ${connected ? 'bg-emerald-50 text-emerald-700 ring-emerald-200' : 'bg-amber-50 text-amber-800 ring-amber-200'}`}>
          {connected ? <Wifi className="h-3.5 w-3.5" aria-hidden /> : <WifiOff className="h-3.5 w-3.5" aria-hidden />}
          {connected ? 'Live updates on' : 'Live updates off — polling every 30 s'}
        </span>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatCard label="Online" value={counts.online} icon={Activity} tone="green" hint={`of ${counts.total} screens`} />
        <StatCard label="Offline" value={counts.offline} icon={WifiOff} tone="red" />
        <StatCard label="Unknown" value={counts.unknown} icon={AlertTriangle} tone="slate" hint="never reported" />
        <StatCard label="Maintenance / disabled" value={counts.maintenance + counts.disabled} icon={Radio} tone="amber" hint={`${counts.simulated} simulated · ${counts.hardware} physical`} />
      </div>

      <Card title="Deliveries in the last 24 hours">
        <div className="flex flex-wrap gap-2">
          {Object.entries(DELIVERY_STATES).map(([k, m]) => (
            <span key={k} className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ring-1 ring-inset ${m.cls}`}>
              {m.label} <strong>{last24h[k] || 0}</strong>
            </span>
          ))}
        </div>
      </Card>

      <Card title="Screens">
        <div className="-mx-4 overflow-x-auto sm:mx-0">
          <table className="min-w-full text-left text-sm">
            <thead className="text-xs uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-4 py-2 font-medium">Screen</th>
                <th className="px-4 py-2 font-medium">Status</th>
                <th className="px-4 py-2 font-medium">Heartbeat</th>
                <th className="px-4 py-2 font-medium">Gateway</th>
                <th className="px-4 py-2 font-medium">Showing</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {screens.map((s) => (
                <tr key={s._id}>
                  <td className="px-4 py-2">
                    <Link to={`/screens/${s._id}`} className="font-medium text-slate-900 hover:underline">{s.name}</Link>
                    <p className="text-xs text-slate-500">{s.code} · {humanize(s.integrationMode)}{s.isDemo ? ' · demo' : ''}</p>
                  </td>
                  <td className="px-4 py-2">
                    <div className="flex flex-wrap gap-1">
                      <StatusBadge status={s.connectionStatus} />
                      {s.displayStatus !== 'active' && <StatusBadge status="connecting" label={humanize(s.displayStatus)} />}
                    </div>
                    {s.integrationMode === 'simulated' && <p className="mt-0.5 text-xs text-slate-500"><MonitorPlay className="mr-1 inline h-3 w-3" aria-hidden />{s.liveReceivers || 0} display page(s) open</p>}
                  </td>
                  <td className="px-4 py-2 text-xs text-slate-600">{timeAgo(s.lastHeartbeatAt)}</td>
                  <td className="px-4 py-2 text-xs text-slate-600">{s.gateway ? `${s.gateway.name} (${s.gateway.isSimulated ? 'simulated' : s.gateway.status})` : '—'}</td>
                  <td className="max-w-[16rem] truncate px-4 py-2 text-xs text-slate-600">{s.currentContent?.title || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card
          title="Gateways"
          action={canManage && (
            <Button variant="secondary" className="!px-3 !py-1.5" onClick={() => setRegisterOpen(true)}>
              <Plus className="h-4 w-4" aria-hidden /> Register gateway
            </Button>
          )}
        >
          <ul className="divide-y divide-slate-100">
            {gateways.map((g) => (
              <li key={g._id} className="py-2 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-medium text-slate-900">{g.name}</p>
                    <p className="text-xs text-slate-500">
                      {g.isSimulated ? 'Built-in simulated gateway' : `${humanize(g.type)} · last heartbeat ${timeAgo(g.lastHeartbeatAt)}`}
                      {g.apiKeyPrefix ? ` · key ${g.apiKeyPrefix}…` : ''}
                      {g.supportedAdapters?.length ? ` · adapters: ${g.supportedAdapters.join(', ')}` : ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <StatusBadge status={g.isSimulated ? 'simulated' : g.isActive ? g.status : 'offline'} label={!g.isActive ? 'Disabled' : undefined} />
                    {canManage && !g.isSimulated && (
                      <>
                        <button type="button" disabled={Boolean(gwBusy)} onClick={() => gwAction(`rot-${g._id}`, () => gatewaysApi.rotateKey(g._id), 'Key rotated. The old key no longer works.')} className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-navy-700 ring-1 ring-navy-200 hover:bg-navy-50">
                          <KeyRound className="h-3 w-3" aria-hidden /> New key
                        </button>
                        <button type="button" disabled={Boolean(gwBusy)} onClick={() => gwAction(`act-${g._id}`, () => gatewaysApi.update(g._id, { isActive: !g.isActive }), g.isActive ? 'Gateway disabled.' : 'Gateway enabled.')} className="rounded-md px-2 py-1 text-xs font-medium text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50">
                          {g.isActive ? 'Disable' : 'Enable'}
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-xs text-slate-500">A physical gateway shows “online” only while its agent is connected and sending heartbeats.</p>
        </Card>

        <Card title="Recent problems (24 h)">
          {!recentProblems.length && <p className="text-sm text-slate-500">No failed or unconfirmed deliveries.</p>}
          <ul className="divide-y divide-slate-100">
            {recentProblems.map((d) => (
              <li key={d._id} className="py-2 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="min-w-0 truncate"><span className="font-medium">{d.announcement?.title}</span> → {d.screen?.name}</p>
                  <DeliveryBadge state={d.state} label={d.stateLabel} isSimulated={d.isSimulated} />
                </div>
                <p className="text-xs text-slate-500">{formatDateTime(d.createdAt)}{d.errorMessage ? ` · ${d.errorMessage}` : ''}</p>
              </li>
            ))}
          </ul>
          <Link to="/screens/history" className="mt-2 inline-block text-xs font-medium text-navy-700 hover:underline">Full display history</Link>
        </Card>
      </div>

      {can(PERM.SETTINGS_MANAGE) && <Branding toast={toast} />}

      <Dialog
        open={registerOpen}
        title="Register a physical gateway"
        onClose={() => setRegisterOpen(false)}
        footer={
          <>
            <Button variant="secondary" onClick={() => setRegisterOpen(false)}>Cancel</Button>
            <Button onClick={register} loading={gwBusy === 'register'}>Register</Button>
          </>
        }
      >
        <form onSubmit={register} className="space-y-3">
          <Field label="Name"><TextInput value={gwForm.name} onChange={(e) => setGwForm((f) => ({ ...f, name: e.target.value }))} maxLength={100} placeholder="Block A Raspberry Pi" /></Field>
          <Field label="Location"><TextInput value={gwForm.location} onChange={(e) => setGwForm((f) => ({ ...f, location: e.target.value }))} maxLength={200} placeholder="Server room, Block A" /></Field>
          <p className="text-xs text-slate-500">You'll get an API key once. The gateway agent connects outbound to this server with it; nothing is sent to any LED controller until a verified adapter is installed on the gateway.</p>
        </form>
      </Dialog>

      <KeyDialog shown={shownKey} onClose={() => setShownKey(null)} toast={toast} />
    </div>
  );
}
