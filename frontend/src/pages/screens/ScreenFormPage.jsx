import { ArrowLeft, Info, Save } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { gatewaysApi, referenceApi, screensApi } from '../../api/endpoints.js';
import { Card } from '../../components/ui/Card.jsx';
import { Button, Field, Notice, SelectInput, TextInput, fieldErrors } from '../../components/ui/Form.jsx';
import { ErrorState, LoadingState } from '../../components/ui/States.jsx';
import { useToast } from '../../components/ui/ToastContext.js';
import { CONNECTION_TYPES, CONTROLLER_BRANDS, CONTROLLER_PROTOCOLS, DISPLAY_STATUSES, SCREEN_TYPES } from '../../display/displayMeta.js';
import { useApi } from '../../hooks/useApi.js';
import { humanize } from '../../utils/format.js';

/**
 * SCREEN REGISTRATION  —  /screens/new  and  /screens/:id/edit   (Super Admin: screens:manage)
 * Records what is known about a physical or simulated screen. Registering a HARDWARE screen
 * only stores its details; nothing is sent to it, and it shows as "unknown" until its gateway
 * reports in. Controller brand/model are informational until a verified adapter exists.
 */
const EMPTY = {
  name: '',
  code: '',
  slug: '',
  screenType: 'indoor_led',
  orientation: 'landscape',
  displayStatus: 'active',
  integrationMode: 'simulated',
  campus: '',
  building: '',
  location: '',
  departments: [],
  widthPx: 384,
  heightPx: 96,
  pixelPitchMm: '',
  brand: 'simulated',
  model: '',
  protocol: 'simulated',
  connectionType: 'simulated',
  controllerNotes: '',
  gateway: '',
  capText: true,
  capScrolling: true,
  capImage: true,
  capVideo: true,
  capConfirm: true,
  notes: '',
};

function fromScreen(s) {
  return {
    ...EMPTY,
    name: s.name,
    code: s.code,
    slug: s.slug || '',
    screenType: s.screenType || 'indoor_led',
    orientation: s.orientation || 'landscape',
    displayStatus: s.displayStatus || 'active',
    integrationMode: s.integrationMode,
    campus: s.campus?._id || s.campus || '',
    building: s.building || '',
    location: s.location || '',
    departments: (s.departments || []).map((d) => d._id || d),
    widthPx: s.dimensions?.widthPx ?? 384,
    heightPx: s.dimensions?.heightPx ?? 96,
    pixelPitchMm: s.dimensions?.pixelPitchMm ?? '',
    brand: s.controller?.brand || 'unknown',
    model: s.controller?.model || '',
    protocol: s.controller?.protocol || 'unknown',
    connectionType: s.controller?.connectionType || (s.integrationMode === 'simulated' ? 'simulated' : 'other'),
    controllerNotes: s.controller?.notes || '',
    gateway: s.gateway?._id || s.gateway || '',
    capText: s.capabilities?.text ?? true,
    capScrolling: s.capabilities?.scrolling ?? true,
    capImage: s.capabilities?.image ?? false,
    capVideo: s.capabilities?.video ?? false,
    capConfirm: s.capabilities?.displayConfirmation ?? false,
    notes: s.notes || '',
  };
}

function toBody(f) {
  const sim = f.integrationMode === 'simulated';
  return {
    name: f.name.trim(),
    code: f.code.trim().toUpperCase(),
    ...(f.slug.trim() ? { slug: f.slug.trim().toLowerCase() } : {}),
    screenType: f.screenType,
    orientation: f.orientation,
    displayStatus: f.displayStatus,
    integrationMode: f.integrationMode,
    ...(f.campus ? { campus: f.campus } : {}),
    building: f.building.trim(),
    location: f.location.trim(),
    departments: f.departments,
    dimensions: { widthPx: Number(f.widthPx), heightPx: Number(f.heightPx), pixelPitchMm: f.pixelPitchMm === '' ? null : Number(f.pixelPitchMm) },
    controller: sim
      ? { brand: 'simulated', protocol: 'simulated', connectionType: 'simulated', model: f.model.trim(), notes: f.controllerNotes }
      : { brand: f.brand, protocol: f.protocol, connectionType: f.connectionType, model: f.model.trim(), notes: f.controllerNotes },
    gateway: f.gateway || null,
    capabilities: { text: f.capText, scrolling: f.capScrolling, image: f.capImage, video: f.capVideo, displayConfirmation: f.capConfirm },
    notes: f.notes,
  };
}

function validate(f) {
  const e = {};
  if (f.name.trim().length < 2) e.name = 'Name must be at least 2 characters';
  if (!/^[A-Za-z0-9_-]{2,30}$/.test(f.code.trim())) e.code = '2–30 letters, digits, "-" or "_"';
  if (f.slug && !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(f.slug.trim().toLowerCase())) e.slug = 'Lowercase letters, digits and single hyphens';
  for (const k of ['widthPx', 'heightPx']) {
    const n = Number(f[k]);
    if (!Number.isInteger(n) || n < 8 || n > 16384) e[k] = '8–16384 px';
  }
  if (f.pixelPitchMm !== '' && !(Number(f.pixelPitchMm) >= 0.5 && Number(f.pixelPitchMm) <= 50)) e.pixelPitchMm = '0.5–50 mm';
  if (f.integrationMode === 'hardware') {
    if (['simulated'].includes(f.brand)) e.brand = 'Choose the real brand, or "unknown"';
    if (f.protocol === 'simulated') e.protocol = 'Choose the real protocol, or "unknown"';
    if (f.connectionType === 'simulated') e.connectionType = 'Choose how the controller is connected';
  }
  return e;
}

const FIELD_MAP = { 'dimensions.widthPx': 'widthPx', 'dimensions.heightPx': 'heightPx', 'dimensions.pixelPitchMm': 'pixelPitchMm', 'controller.brand': 'brand', 'controller.protocol': 'protocol', 'controller.connectionType': 'connectionType' };

export default function ScreenFormPage() {
  const { id } = useParams();
  const isEdit = Boolean(id);
  const navigate = useNavigate();
  const toast = useToast();
  const campuses = useApi((opts) => referenceApi.campuses(opts), []);
  const departments = useApi((opts) => referenceApi.departments(opts), []);
  const gateways = useApi((opts) => gatewaysApi.list(opts), []);
  const existing = useApi((opts) => (isEdit ? screensApi.get(id, opts) : Promise.resolve({ data: null })), [id]);

  const [form, setForm] = useState(null);
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (form) return;
    if (isEdit && existing.data) setForm(fromScreen(existing.data));
    if (!isEdit) setForm(EMPTY);
  }, [isEdit, existing.data, form]);

  if (existing.loading && isEdit) return <LoadingState label="Loading screen…" />;
  if (existing.error) return <ErrorState error={existing.error} onRetry={existing.reload} />;
  if (!form) return <LoadingState />;

  const update = (patch) => {
    setForm((f) => ({ ...f, ...patch }));
    setErrors((er) => ({ ...er, ...Object.fromEntries(Object.keys(patch).map((k) => [k, undefined])) }));
  };
  const set = (key) => (e) => update({ [key]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });

  const setMode = (mode) => {
    if (mode === 'simulated') update({ integrationMode: mode, brand: 'simulated', protocol: 'simulated', connectionType: 'simulated', gateway: '' });
    else update({ integrationMode: mode, brand: 'unknown', protocol: 'unknown', connectionType: 'other', gateway: '', capConfirm: false });
  };

  const gwOptions = (gateways.data || []).filter((g) => (form.integrationMode === 'simulated' ? g.isSimulated : !g.isSimulated));

  const onSubmit = async (e) => {
    e.preventDefault();
    setFormError('');
    const errs = validate(form);
    setErrors(errs);
    if (Object.keys(errs).length) return setFormError('Please correct the highlighted fields.');
    setBusy(true);
    try {
      const body = toBody(form);
      const { data } = isEdit ? await screensApi.update(id, body) : await screensApi.create(body);
      toast.success(isEdit ? 'Screen updated.' : 'Screen registered.');
      navigate(`/screens/${data._id}`, { replace: true });
    } catch (err) {
      const fe = {};
      for (const [k, v] of Object.entries(fieldErrors(err))) fe[FIELD_MAP[k] || k] = v;
      setErrors(fe);
      setFormError(err.code === 'DUPLICATE' || err.status === 409 ? `${err.message} — the screen ID and display URL must be unique.` : err.message);
    } finally {
      setBusy(false);
    }
  };

  const err = (k) => errors[k];
  const hw = form.integrationMode === 'hardware';

  return (
    <div className="space-y-4 pb-20 md:pb-0">
      <Link to={isEdit ? `/screens/${id}` : '/screens'} className="inline-flex items-center gap-1 text-sm font-medium text-navy-700 hover:underline">
        <ArrowLeft className="h-4 w-4" aria-hidden /> {isEdit ? 'Back to screen' : 'All screens'}
      </Link>
      <h1 className="text-xl font-bold text-slate-900 sm:text-2xl">{isEdit ? `Edit ${existing.data?.name}` : 'Register a screen'}</h1>
      <Notice type="error" onClose={formError ? () => setFormError('') : undefined}>{formError}</Notice>

      <form onSubmit={onSubmit} noValidate className="grid gap-4 lg:grid-cols-2">
        <Card title="Identity">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <Field label="Screen name" error={err('name')}>
                <TextInput value={form.name} onChange={set('name')} maxLength={100} error={err('name')} placeholder="Main Gate LED Wall" />
              </Field>
            </div>
            <Field label="Screen ID" error={err('code')} hint="e.g. MAIN-GATE-01">
              <TextInput value={form.code} onChange={set('code')} maxLength={30} error={err('code')} />
            </Field>
            <Field label="Display URL name" error={err('slug')} hint={`/display/${form.slug || form.code.toLowerCase().replace(/[^a-z0-9]+/g, '-') || '…'}`}>
              <TextInput value={form.slug} onChange={set('slug')} maxLength={60} error={err('slug')} placeholder="main-gate" />
            </Field>
            <Field label="Screen type">
              <SelectInput value={form.screenType} onChange={set('screenType')}>
                {SCREEN_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
              </SelectInput>
            </Field>
            <Field label="Display status" hint="Maintenance/disabled screens cannot receive new content">
              <SelectInput value={form.displayStatus} onChange={set('displayStatus')}>
                {DISPLAY_STATUSES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
              </SelectInput>
            </Field>
          </div>
        </Card>

        <Card title="Location">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Campus" hint="Default: first campus">
              <SelectInput value={form.campus} onChange={set('campus')}>
                <option value="">Default campus</option>
                {(campuses.data || []).map((c) => <option key={c._id} value={c._id}>{c.name}</option>)}
              </SelectInput>
            </Field>
            <Field label="Building">
              <TextInput value={form.building} onChange={set('building')} maxLength={100} />
            </Field>
            <div className="sm:col-span-2">
              <Field label="Location on campus">
                <TextInput value={form.location} onChange={set('location')} maxLength={200} placeholder="Above the main entrance" />
              </Field>
            </div>
            <div className="sm:col-span-2">
              <Field label="Departments (staff of these departments may target it)">
                <div className="flex flex-wrap gap-2">
                  {(departments.data || []).map((d) => (
                    <label key={d._id} className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-sm ring-1 ring-slate-200 has-[:checked]:bg-navy-50 has-[:checked]:ring-navy-300">
                      <input type="checkbox" checked={form.departments.includes(d._id)} onChange={() => update({ departments: form.departments.includes(d._id) ? form.departments.filter((x) => x !== d._id) : [...form.departments, d._id] })} />
                      {d.code}
                    </label>
                  ))}
                  {departments.data?.length === 0 && <span className="text-xs text-slate-400">No departments yet.</span>}
                </div>
              </Field>
            </div>
          </div>
        </Card>

        <Card title="Panel">
          <div className="grid gap-3 sm:grid-cols-3">
            <Field label="Width (px)" error={err('widthPx')}>
              <TextInput type="number" value={form.widthPx} onChange={set('widthPx')} error={err('widthPx')} />
            </Field>
            <Field label="Height (px)" error={err('heightPx')}>
              <TextInput type="number" value={form.heightPx} onChange={set('heightPx')} error={err('heightPx')} />
            </Field>
            <Field label="Pixel pitch (mm)" error={err('pixelPitchMm')}>
              <TextInput type="number" step="0.1" value={form.pixelPitchMm} onChange={set('pixelPitchMm')} error={err('pixelPitchMm')} placeholder="e.g. 10" />
            </Field>
            <Field label="Orientation">
              <SelectInput value={form.orientation} onChange={set('orientation')}>
                <option value="landscape">Landscape</option>
                <option value="portrait">Portrait</option>
              </SelectInput>
            </Field>
            <div className="text-xs text-slate-500 sm:col-span-2 sm:self-end">
              Resolution {form.widthPx}×{form.heightPx}
              {form.pixelPitchMm ? ` · approx. ${((form.widthPx * form.pixelPitchMm) / 1000).toFixed(2)} m × ${((form.heightPx * form.pixelPitchMm) / 1000).toFixed(2)} m` : ''}
            </div>
            <fieldset className="sm:col-span-3">
              <legend className="mb-1 text-sm font-medium text-slate-700">Can show</legend>
              <div className="flex flex-wrap gap-3 text-sm">
                {[['capText', 'Text'], ['capScrolling', 'Scrolling'], ['capImage', 'Images'], ['capVideo', 'Video'], ['capConfirm', 'Reports display confirmation']].map(([k, l]) => (
                  <label key={k} className="inline-flex items-center gap-1.5">
                    <input type="checkbox" checked={form[k]} onChange={set(k)} /> {l}
                  </label>
                ))}
              </div>
            </fieldset>
          </div>
        </Card>

        <Card title="Controller & connection">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <Field label="Integration">
                <div className="grid grid-cols-2 gap-1 rounded-lg bg-slate-100 p-1 text-sm font-medium" role="radiogroup">
                  {[['simulated', 'Simulated (browser display)'], ['hardware', 'Physical LED (via gateway)']].map(([v, l]) => (
                    <button key={v} type="button" role="radio" aria-checked={form.integrationMode === v} onClick={() => setMode(v)} className={`rounded-md px-2 py-1.5 ${form.integrationMode === v ? 'bg-white text-navy-900 shadow-sm' : 'text-slate-600'}`}>
                      {l}
                    </button>
                  ))}
                </div>
              </Field>
            </div>
            {hw && (
              <p className="flex items-start gap-2 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900 ring-1 ring-amber-200 sm:col-span-2">
                <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
                Recording the controller here does not connect to it. Content reaches a physical screen only through a gateway agent with a verified controller adapter (planned for a later phase). Until then deliveries report the real outcome, never "displayed".
              </p>
            )}
            {hw && (
              <>
                <Field label="Controller brand" error={err('brand')}>
                  <SelectInput value={form.brand} onChange={set('brand')} error={err('brand')}>
                    {CONTROLLER_BRANDS.filter((b) => b !== 'simulated').map((b) => <option key={b} value={b}>{humanize(b)}</option>)}
                  </SelectInput>
                </Field>
                <Field label="Controller model">
                  <TextInput value={form.model} onChange={set('model')} maxLength={100} placeholder="As printed on the controller" />
                </Field>
                <Field label="Protocol" error={err('protocol')}>
                  <SelectInput value={form.protocol} onChange={set('protocol')} error={err('protocol')}>
                    {CONTROLLER_PROTOCOLS.filter((b) => b !== 'simulated').map((b) => <option key={b} value={b}>{humanize(b)}</option>)}
                  </SelectInput>
                </Field>
                <Field label="Connection type" error={err('connectionType')}>
                  <SelectInput value={form.connectionType} onChange={set('connectionType')} error={err('connectionType')}>
                    {CONNECTION_TYPES.filter((c) => c.value !== 'simulated').map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
                  </SelectInput>
                </Field>
              </>
            )}
            <div className="sm:col-span-2">
              <Field label="Gateway" hint={hw ? 'The on-site agent that will talk to this controller' : 'Simulated screens use the built-in simulated gateway'}>
                <SelectInput value={form.gateway} onChange={set('gateway')}>
                  <option value="">{hw ? 'Not assigned yet' : 'Default simulated gateway'}</option>
                  {gwOptions.map((g) => <option key={g._id} value={g._id}>{g.name} ({g.isSimulated ? 'simulated' : g.status})</option>)}
                </SelectInput>
              </Field>
            </div>
            <div className="sm:col-span-2">
              <Field label="Controller notes">
                <textarea rows={2} maxLength={1000} value={form.controllerNotes} onChange={set('controllerNotes')} className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm" placeholder="Vendor contact, software used today, IP address (no passwords)" />
              </Field>
            </div>
          </div>
        </Card>

        <div className="flex justify-end gap-2 lg:col-span-2">
          <Link to={isEdit ? `/screens/${id}` : '/screens'} className="rounded-lg px-4 py-2.5 text-sm font-medium text-slate-600 hover:bg-slate-100">Cancel</Link>
          <Button type="submit" loading={busy}>
            <Save className="h-4 w-4" aria-hidden /> {isEdit ? 'Save changes' : 'Register screen'}
          </Button>
        </div>
      </form>
    </div>
  );
}
