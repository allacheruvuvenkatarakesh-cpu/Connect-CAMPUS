import { AlertTriangle, ArrowLeft, CheckCircle2, ClipboardList, Cpu, Save, ShieldAlert } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { screensApi } from '../../api/endpoints.js';
import { PERM } from '../../auth/permissions.js';
import { useAuth } from '../../auth/useAuth.js';
import { Card } from '../../components/ui/Card.jsx';
import { Button, Notice, inputCls } from '../../components/ui/Form.jsx';
import { ErrorState, LoadingState } from '../../components/ui/States.jsx';
import { useToast } from '../../components/ui/ToastContext.js';
import { useApi } from '../../hooks/useApi.js';
import { ENUM_LABELS, HW_GROUPS, HW_HINTS, READINESS, SOURCE_LABELS, STATUS_LABELS, formToBody, profileToForm } from '../../led/ledMeta.js';
import { formatDateTime } from '../../utils/format.js';

/**
 * HARDWARE DISCOVERY — /screens/:id/hardware
 * Records what is known about the physical controller, one fact at a time, with how sure we are
 * and where it came from. Nothing here contacts the controller or scans the network.
 */
const field = `${inputCls} border-slate-200 focus:border-navy-500 focus:ring-navy-100 !py-2 text-sm`;

const STEPS = [
  {
    title: 'In the LedArt Lite app (on the phone that already works with the board)',
    items: [
      'Connect to the board as you normally do. Note whether the phone joins the board’s own Wi-Fi (its network name is often printed on the controller or in the app) or the campus Wi-Fi.',
      'Open the device / screen information pages and write down — or screenshot — the controller model, device ID, firmware version and the screen parameters (width × height in pixels, single/dual colour).',
      'Note the app version (About / Settings). The App Store lists LedArt-Lite’s publisher as Shenzhen Huidu Technology, so the controller is probably a Huidu card — but confirm it from the label, not the app.',
      'Do not change screen parameters or passwords while collecting information.',
    ],
  },
  {
    title: 'From the controller label — safely',
    items: [
      'Ask the electrician, installer or supplier to read or photograph the label on the controller card. Most cards have the model printed on them.',
      'Do NOT open an energised cabinet, touch terminals or unplug cables yourself. If the label is not visible from outside, leave it to qualified staff with the power isolated.',
      'The supplier’s invoice or installation sheet often names the controller model too.',
    ],
  },
  {
    title: 'From the manufacturer or supplier',
    items: [
      'Ask: “Does this controller have a documented SDK or network API that other software may use to send text? Please send the document and its licence terms.”',
      'A phone app working does NOT mean other software may talk to the board. Only a written SDK/API document counts as a documented interface.',
      'Ask whether the controller can report what it is displaying (display confirmation) — most cannot.',
    ],
  },
  {
    title: 'From the network administrator',
    items: [
      'With their authorisation, ask whether the controller has a fixed IP address on the campus network, or only its own hotspot.',
      'Never scan the network or try passwords to find the board.',
    ],
  },
];

export default function ScreenHardwarePage() {
  const { id } = useParams();
  const { can } = useAuth();
  const toast = useToast();
  const canEdit = can(PERM.HARDWARE_MANAGE);
  const { data, error, loading, reload } = useApi((opts) => screensApi.hardware(id, opts), [id]);
  const [form, setForm] = useState(null);
  const [errors, setErrors] = useState({});
  const [msg, setMsg] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (data && !form) setForm(profileToForm(data.profile));
  }, [data, form]);

  if (loading || (!form && !error)) return <LoadingState label="Loading hardware information…" />;
  if (error) return <ErrorState error={error} onRetry={reload} />;

  const { screen, readiness, labels, options } = data;
  const r = READINESS[readiness.readiness] || READINESS.not_started;
  const setField = (f, patch) => {
    setForm((cur) => ({ ...cur, fields: { ...cur.fields, [f]: { ...cur.fields[f], ...patch } } }));
    setErrors((e) => ({ ...e, [f]: undefined }));
  };

  const save = async () => {
    setMsg('');
    const { body, errors: v } = formToBody(form);
    setErrors(v);
    if (Object.keys(v).length) {
      setMsg('Please correct the highlighted fields.');
      return;
    }
    setSaving(true);
    try {
      const res = await screensApi.updateHardware(id, body);
      setForm(profileToForm(res.data.profile));
      toast.success('Hardware information saved');
      reload();
    } catch (e) {
      const m = {};
      for (const d of e.details || []) if (d?.field) m[d.field.replace(/^fields\./, '')] = d.message;
      setErrors(m);
      setMsg(e.message);
    } finally {
      setSaving(false);
    }
  };

  const enumOptions = (f) => (options[f] ? options[f] : null);

  return (
    <div className="space-y-4 pb-24 md:pb-0">
      <Link to="/led" className="inline-flex items-center gap-1 text-sm font-medium text-navy-700 hover:underline"><ArrowLeft className="h-4 w-4" aria-hidden /> LED operations</Link>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-xl font-bold text-slate-900 sm:text-2xl"><Cpu className="h-6 w-6 text-navy-700" aria-hidden /> Hardware discovery: {screen.name}</h1>
          <p className="text-sm text-slate-500">
            {screen.code} · {screen.integrationMode === 'simulated' ? 'browser simulator screen' : `hardware screen via ${screen.gateway?.name || 'no gateway'}`} · configured {screen.dimensions?.widthPx}×{screen.dimensions?.heightPx}px
          </p>
        </div>
        <span className={`inline-flex items-center rounded-full px-3 py-1 text-xs font-semibold ring-1 ${r.cls}`}>{r.label}</span>
      </div>

      <div className="flex items-start gap-2 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900 ring-1 ring-amber-200" role="note">
        <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0" aria-hidden />
        <p>Collect information without risk: from the app, labels visible from outside, documents and authorised staff. Never open an energised controller cabinet, touch electrical terminals, scan the network or try passwords. Controller passwords are never entered here — they stay on the gateway computer.</p>
      </div>
      <Notice type="error" onClose={msg ? () => setMsg('') : undefined}>{msg}</Notice>

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          {HW_GROUPS.map((g) => (
            <Card key={g.title} title={g.title}>
              <div className="space-y-4">
                {g.fields.map((f) => {
                  const x = form.fields[f];
                  const opts = enumOptions(f);
                  const err = errors[f];
                  return (
                    <div key={f} className={`rounded-lg p-3 ring-1 ${err ? 'ring-red-300' : x.status === 'verified' ? 'ring-emerald-200' : x.value ? 'ring-amber-200' : 'ring-slate-200'}`}>
                      <label htmlFor={`hw-${f}`} className="text-sm font-medium text-slate-800">{labels[f]}</label>
                      <p className="mb-2 text-xs text-slate-500">{HW_HINTS[f]}</p>
                      <div className="grid gap-2 sm:grid-cols-4">
                        <div className="sm:col-span-2">
                          {opts ? (
                            <select id={`hw-${f}`} className={field} value={x.value || 'unknown'} disabled={!canEdit} onChange={(e) => setField(f, { value: e.target.value === 'unknown' ? '' : e.target.value, status: e.target.value === 'unknown' ? 'unknown' : x.status === 'unknown' ? 'reported' : x.status })}>
                              {opts.map((o) => <option key={o} value={o}>{ENUM_LABELS[f]?.[o] || o}</option>)}
                            </select>
                          ) : (
                            <input id={`hw-${f}`} className={field} value={x.value} disabled={!canEdit} maxLength={300} placeholder="Unknown" onChange={(e) => setField(f, { value: e.target.value, status: e.target.value && x.status === 'unknown' ? 'reported' : e.target.value ? x.status : 'unknown' })} />
                          )}
                        </div>
                        <select aria-label={`${labels[f]} confidence`} className={field} value={x.status} disabled={!canEdit || !x.value} onChange={(e) => setField(f, { status: e.target.value })}>
                          {Object.entries(STATUS_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                        </select>
                        <select aria-label={`${labels[f]} source`} className={field} value={x.source} disabled={!canEdit || !x.value} onChange={(e) => setField(f, { source: e.target.value })}>
                          {Object.entries(SOURCE_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                        </select>
                        <input aria-label={`${labels[f]} note`} className={`${field} sm:col-span-4`} value={x.note} disabled={!canEdit} maxLength={300} placeholder="Note (optional)" onChange={(e) => setField(f, { note: e.target.value })} />
                      </div>
                      {err && <p className="mt-1 text-xs font-medium text-red-600" role="alert">{err}</p>}
                    </div>
                  );
                })}
              </div>
            </Card>
          ))}
          <Card title="Notes">
            <textarea className={`${field} min-h-24`} value={form.notes} disabled={!canEdit} maxLength={2000} onChange={(e) => setForm((c) => ({ ...c, notes: e.target.value }))} placeholder="Where the board is, who maintains it, what the supplier said…" />
          </Card>
        </div>

        <div className="space-y-4">
          <div className="lg:sticky lg:top-4 lg:space-y-4">
            <Card title="Readiness for a real adapter">
              <p className="text-sm text-slate-700">{readiness.knownCount} of {readiness.total} facts recorded.</p>
              {readiness.adapterAllowed ? (
                <p className="mt-2 flex items-start gap-1.5 text-sm text-emerald-700"><CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden /> Enough verified, documented information to develop a controller adapter.</p>
              ) : (
                <p className="mt-2 text-sm text-slate-600">Physical delivery stays in simulator mode until the controller is identified and a documented interface is confirmed.</p>
              )}
              {readiness.missing.length > 0 && (
                <div className="mt-3">
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Still missing</p>
                  <ul className="mt-1 list-disc pl-5 text-sm text-slate-700">{readiness.missing.map((m) => <li key={m}>{m}</li>)}</ul>
                </div>
              )}
              {readiness.unverified.length > 0 && (
                <div className="mt-3">
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Reported but not verified</p>
                  <ul className="mt-1 list-disc pl-5 text-sm text-slate-700">{readiness.unverified.map((m) => <li key={m}>{m}</li>)}</ul>
                </div>
              )}
              {readiness.warnings.map((w) => <p key={w} className="mt-3 flex items-start gap-1.5 text-xs text-amber-800"><AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden /> {w}</p>)}
            </Card>

            <Card title="Checklist">
              {[
                ['appScreensRecorded', 'LedArt Lite device/screen pages recorded'],
                ['controllerLabelRecorded', 'Controller label recorded (by qualified staff)'],
                ['vendorContacted', 'Manufacturer / supplier contacted'],
                ['documentationReceived', 'SDK / API document received'],
                ['networkAdminConsulted', 'Network administrator consulted'],
              ].map(([k, label]) => (
                <label key={k} className="flex items-center gap-2 py-1 text-sm text-slate-700">
                  <input type="checkbox" checked={Boolean(form.checklist[k])} disabled={!canEdit} onChange={(e) => setForm((c) => ({ ...c, checklist: { ...c.checklist, [k]: e.target.checked } }))} className="rounded border-slate-300" />
                  {label}
                </label>
              ))}
            </Card>

            {canEdit && (
              <Button type="button" onClick={save} loading={saving} className="w-full">
                <Save className="h-4 w-4" aria-hidden /> Save hardware information
              </Button>
            )}
            {data.profile.updatedAt && <p className="text-center text-xs text-slate-400">Last updated {formatDateTime(data.profile.updatedAt)}{data.profile.updatedBy?.name ? ` by ${data.profile.updatedBy.name}` : ''}</p>}

            <Card title="How to collect this information">
              <ol className="space-y-3">
                {STEPS.map((s, i) => (
                  <li key={s.title}>
                    <p className="flex items-center gap-1.5 text-sm font-semibold text-slate-800"><ClipboardList className="h-4 w-4 text-navy-600" aria-hidden /> {i + 1}. {s.title}</p>
                    <ul className="mt-1 list-disc space-y-1 pl-5 text-xs text-slate-600">{s.items.map((t) => <li key={t}>{t}</li>)}</ul>
                  </li>
                ))}
              </ol>
            </Card>
          </div>
        </div>
      </div>
    </div>
  );
}
