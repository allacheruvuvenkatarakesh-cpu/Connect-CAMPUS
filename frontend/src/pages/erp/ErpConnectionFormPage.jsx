import { ArrowLeft, Archive, CheckCircle2, FlaskConical, KeyRound, Plug, Save, Server, XCircle } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { erpApi } from '../../api/endpoints.js';
import { MockBanner } from '../../components/erp/ErpBits.jsx';
import { Card } from '../../components/ui/Card.jsx';
import { Button, Field, Notice, PasswordInput, SelectInput, TextInput, inputCls } from '../../components/ui/Form.jsx';
import { ErrorState, LoadingState } from '../../components/ui/States.jsx';
import { useToast } from '../../components/ui/ToastContext.js';
import { ANNOUNCEABLE, AUTH_TYPES, ERP_FIELDS, ERP_TYPES, INTERVALS, REQUIRED_FIELDS, TYPE_LABEL, endpointRows, toConnectionBody } from '../../erp/erpMeta.js';
import { useApi } from '../../hooks/useApi.js';

/**
 * ERP CONNECTION SETUP — /erp/connections/new and /erp/connections/:id/edit  (erp:manage)
 * MOCK mode uses built-in sample data. REST mode calls YOUR ERP's documented API: base URL,
 * authentication, one path per data type and an optional field mapping.
 * Secrets are write-only: once saved they are stored encrypted and never shown again.
 */
const EMPTY = {
  name: '',
  mode: 'mock',
  vendor: '',
  baseUrl: '',
  testPath: '',
  authType: 'api_key_header',
  headerName: 'X-API-Key',
  username: '',
  credentialSource: 'stored',
  credentialEnv: '',
  secret: '',
  hasStoredSecret: false,
  endpoints: endpointRows([]),
  syncIntervalMinutes: 0,
  autoDraftTypes: [],
  translateToTelugu: false,
  isActive: true,
  mockScenario: 'normal',
};
const textareaCls = `${inputCls} border-slate-200 font-mono text-xs focus:border-navy-500 focus:ring-navy-100`;

function fromConnection(c) {
  return {
    ...EMPTY,
    name: c.name,
    mode: c.mode,
    vendor: c.vendor || '',
    baseUrl: c.baseUrl || '',
    testPath: c.testPath || '',
    authType: c.auth.type,
    headerName: c.auth.headerName || 'X-API-Key',
    username: c.auth.username || '',
    credentialSource: c.auth.credentialEnv ? 'env' : 'stored',
    credentialEnv: c.auth.credentialEnv || '',
    hasStoredSecret: c.auth.hasStoredSecret,
    endpoints: endpointRows(c.endpoints),
    syncIntervalMinutes: c.syncIntervalMinutes,
    autoDraftTypes: c.autoDraftTypes,
    translateToTelugu: c.translateToTelugu,
    isActive: c.isActive,
    mockScenario: c.mockScenario || 'normal',
  };
}

export default function ErpConnectionFormPage() {
  const { id } = useParams();
  const isNew = !id;
  const navigate = useNavigate();
  const toast = useToast();
  const existing = useApi((opts) => (id ? erpApi.connection(id, opts) : Promise.resolve({ data: null })), [id]);
  const dash = useApi((opts) => erpApi.dashboard(opts), []);
  const [f, setF] = useState(null);
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState('');
  const [test, setTest] = useState(null);

  useEffect(() => {
    if (f) return;
    if (isNew) setF({ ...EMPTY });
    else if (existing.data) setF(fromConnection(existing.data));
  }, [existing.data, f, isNew]);

  if (existing.loading || (!isNew && !f && !existing.error)) return <LoadingState label="Loading connection…" />;
  if (existing.error) return <ErrorState error={existing.error} onRetry={existing.reload} />;
  if (!f) return <LoadingState />;

  const env = dash.data?.environment;
  const set = (patch) => {
    setF((cur) => ({ ...cur, ...patch }));
    setTest(null);
  };
  const setEndpoint = (i, patch) => set({ endpoints: f.endpoints.map((e, j) => (j === i ? { ...e, ...patch } : e)) });
  const toggleDraftType = (t) => set({ autoDraftTypes: f.autoDraftTypes.includes(t) ? f.autoDraftTypes.filter((x) => x !== t) : [...f.autoDraftTypes, t] });
  const err = (k) => errors[k];

  const mapServerErrors = (e) => {
    const m = {};
    for (const d of e.details || []) if (d?.field) m[d.field.replace(/^auth\./, '')] = d.message;
    setErrors(m);
    setFormError(e.message);
  };

  const runTest = async () => {
    setTest(null);
    setFormError('');
    // Unsaved changes are tested as typed; otherwise the saved connection (with its stored secret).
    const { body, errors: v } = toConnectionBody(f, { isNew: true });
    let payload;
    if (!isNew && !f.secret && (f.mode === 'mock' || f.credentialSource === 'stored')) payload = { connectionId: id };
    else {
      const local = { ...v };
      delete local.name;
      delete local.secret;
      if (Object.keys(local).length) {
        setErrors(v);
        setFormError('Please correct the highlighted fields before testing.');
        return;
      }
      payload = { config: { mode: body.mode, ...(body.mode === 'rest' ? { baseUrl: body.baseUrl, testPath: body.testPath, auth: body.auth, endpoints: body.endpoints } : { mockScenario: body.mockScenario }) } };
    }
    setBusy('test');
    try {
      const { data } = await erpApi.test(payload);
      setTest({ ok: data.ok, text: data.message + (data.sample ? ` — ${data.sample.items ?? 0} ${TYPE_LABEL[data.sample.type]?.toLowerCase()} found` : ''), verified: data.verifiedLive });
    } catch (e) {
      if (e.status === 400) mapServerErrors(e);
      setTest({ ok: false, text: e.message });
    } finally {
      setBusy('');
    }
  };

  const save = async () => {
    setFormError('');
    const { body, errors: v } = toConnectionBody(f, { isNew });
    setErrors(v);
    if (Object.keys(v).length) {
      setFormError('Please correct the highlighted fields.');
      return;
    }
    setBusy('save');
    try {
      const { data } = isNew ? await erpApi.createConnection(body) : await erpApi.updateConnection(id, body);
      toast.success(isNew ? 'ERP connection created' : 'ERP connection saved');
      navigate(data.mode === 'rest' && !data.verifiedLive ? `/erp/connections/${data._id}/edit` : '/erp', { replace: true });
      if (!isNew) setF(fromConnection(data));
    } catch (e) {
      mapServerErrors(e);
    } finally {
      setBusy('');
    }
  };

  const archive = async () => {
    if (!window.confirm('Archive this connection? Its stored secret is erased; imported records and drafts are kept.')) return;
    setBusy('archive');
    try {
      await erpApi.archiveConnection(id);
      toast.success('Connection archived');
      navigate('/erp', { replace: true });
    } catch (e) {
      setFormError(e.message);
    } finally {
      setBusy('');
    }
  };

  const isRest = f.mode === 'rest';

  return (
    <div className="space-y-4 pb-24 md:pb-0">
      <Link to="/erp" className="inline-flex items-center gap-1 text-sm font-medium text-navy-700 hover:underline">
        <ArrowLeft className="h-4 w-4" aria-hidden /> ERP integration
      </Link>
      <h1 className="text-xl font-bold text-slate-900 sm:text-2xl">{isNew ? 'Add ERP connection' : `Edit ${existing.data?.name}`}</h1>
      <Notice type="error" onClose={formError ? () => setFormError('') : undefined}>{formError}</Notice>

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <Card title="Connection">
            <fieldset>
              <legend className="sr-only">Connection type</legend>
              <div className="grid gap-2 sm:grid-cols-2">
                {[
                  { v: 'mock', icon: FlaskConical, t: 'MOCK (sample data)', d: 'Built-in sample exams, holidays, placements and events. No network. Never shown as a real ERP.' },
                  { v: 'rest', icon: Server, t: 'REST API (your ERP)', d: "Reads your ERP's documented JSON API with its credentials." },
                ].map((o) => (
                  <label key={o.v} className={`flex cursor-pointer gap-3 rounded-xl p-3 ring-1 ${f.mode === o.v ? 'bg-navy-50 ring-navy-300' : 'bg-white ring-slate-200'}`}>
                    <input type="radio" name="mode" value={o.v} checked={f.mode === o.v} onChange={() => set({ mode: o.v })} className="mt-1" />
                    <span>
                      <span className="flex items-center gap-1.5 text-sm font-semibold text-slate-900"><o.icon className="h-4 w-4" aria-hidden /> {o.t}</span>
                      <span className="mt-0.5 block text-xs text-slate-500">{o.d}</span>
                    </span>
                  </label>
                ))}
              </div>
            </fieldset>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <Field label="Name" htmlFor="erp-name" error={err('name')}>
                <TextInput id="erp-name" value={f.name} maxLength={80} onChange={(e) => set({ name: e.target.value })} error={err('name')} placeholder={isRest ? 'College ERP' : 'Sample ERP (mock)'} />
              </Field>
              <Field label="ERP product (optional)" htmlFor="erp-vendor">
                <TextInput id="erp-vendor" value={f.vendor} maxLength={80} onChange={(e) => set({ vendor: e.target.value })} />
              </Field>
            </div>
            {!isRest && (
              <div className="mt-3 space-y-3">
                <MockBanner>MOCK data is for trying the workflow. Drafts made from it are titled “[MOCK]”. Use a REST connection for real college information.</MockBanner>
                <Field label="Simulate" htmlFor="erp-scenario" hint="Use failures to see how errors and recovery look.">
                  <SelectInput id="erp-scenario" value={f.mockScenario} onChange={(e) => set({ mockScenario: e.target.value })} className="sm:!w-72">
                    <option value="normal">Normal sample data</option>
                    <option value="auth_error">Rejected credentials (401)</option>
                    <option value="server_error">ERP server error (503)</option>
                  </SelectInput>
                </Field>
              </div>
            )}
            {isRest && (
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <Field label="ERP base URL" htmlFor="erp-url" error={err('baseUrl')} hint="From your ERP vendor's API documentation">
                  <TextInput id="erp-url" value={f.baseUrl} onChange={(e) => set({ baseUrl: e.target.value })} placeholder="https://erp.college.edu" error={err('baseUrl')} inputMode="url" />
                </Field>
                <Field label="Test path (optional)" htmlFor="erp-testpath" error={err('testPath')} hint="A cheap endpoint such as /api/health. Empty = first enabled endpoint.">
                  <TextInput id="erp-testpath" value={f.testPath} onChange={(e) => set({ testPath: e.target.value })} placeholder="/api/health" error={err('testPath')} />
                </Field>
              </div>
            )}
          </Card>

          {isRest && (
            <Card title="Authentication">
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Method" htmlFor="erp-auth">
                  <SelectInput id="erp-auth" value={f.authType} onChange={(e) => set({ authType: e.target.value })}>
                    {AUTH_TYPES.map((a) => <option key={a.value} value={a.value}>{a.label}</option>)}
                  </SelectInput>
                </Field>
                {f.authType === 'api_key_header' && (
                  <Field label="Header name" htmlFor="erp-header">
                    <TextInput id="erp-header" value={f.headerName} onChange={(e) => set({ headerName: e.target.value })} />
                  </Field>
                )}
                {f.authType === 'basic' && (
                  <Field label="Username" htmlFor="erp-user" error={err('username')}>
                    <TextInput id="erp-user" value={f.username} onChange={(e) => set({ username: e.target.value })} autoComplete="off" error={err('username')} />
                  </Field>
                )}
              </div>
              {f.authType !== 'none' && (
                <fieldset className="mt-4 space-y-3">
                  <legend className="text-sm font-medium text-slate-700">Where is the {f.authType === 'basic' ? 'password' : 'key/token'} kept?</legend>
                  <label className="flex items-start gap-2 text-sm">
                    <input type="radio" name="cred" checked={f.credentialSource === 'stored'} onChange={() => set({ credentialSource: 'stored' })} className="mt-1" disabled={env && !env.encryptionAvailable} />
                    <span>
                      Stored encrypted in the database
                      {env && !env.encryptionAvailable && <span className="block text-xs text-amber-700">Unavailable: the server has no ERP_ENCRYPTION_KEY.</span>}
                    </span>
                  </label>
                  {f.credentialSource === 'stored' && (
                    <Field
                      label={f.authType === 'basic' ? 'Password' : 'API key / token'}
                      htmlFor="erp-secret"
                      error={err('secret')}
                      hint={f.hasStoredSecret ? 'A secret is saved (hidden). Leave empty to keep it, or type a new one to replace it.' : 'Write-only: it is encrypted and never shown again.'}
                    >
                      <PasswordInput id="erp-secret" value={f.secret} onChange={(e) => set({ secret: e.target.value })} autoComplete="new-password" error={err('secret')} />
                    </Field>
                  )}
                  <label className="flex items-start gap-2 text-sm">
                    <input type="radio" name="cred" checked={f.credentialSource === 'env'} onChange={() => set({ credentialSource: 'env' })} className="mt-1" />
                    <span>In a server environment variable (recommended for production)</span>
                  </label>
                  {f.credentialSource === 'env' && (
                    <Field label="Variable name" htmlFor="erp-env" error={err('credentialEnv')} hint="Only names starting with ERP_CRED_ are allowed. The value stays on the server.">
                      <TextInput id="erp-env" list="erp-env-names" value={f.credentialEnv} onChange={(e) => set({ credentialEnv: e.target.value.toUpperCase() })} placeholder="ERP_CRED_COLLEGE" error={err('credentialEnv')} />
                      <datalist id="erp-env-names">{(env?.credentialEnvs || []).map((n) => <option key={n} value={n} />)}</datalist>
                    </Field>
                  )}
                </fieldset>
              )}
              <p className="mt-3 flex items-start gap-1.5 text-xs text-slate-500"><KeyRound className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden /> Secrets never appear in this page after saving, in API responses or in logs.</p>
            </Card>
          )}

          {isRest && (
            <Card title="Data endpoints">
              {err('endpoints') && <p className="mb-2 text-xs font-medium text-red-600" role="alert">{err('endpoints')}</p>}
              <p className="mb-3 text-xs text-slate-500">
                Enable only what your ERP really offers. Each endpoint must return JSON with a list of items. If the ERP uses different field names, map them, one per line: <code className="rounded bg-slate-100 px-1">ourField = erp.field.path</code>.
              </p>
              <ul className="space-y-3">
                {f.endpoints.map((e, i) => (
                  <li key={e.type} className={`rounded-xl p-3 ring-1 ${e.enabled ? 'ring-navy-200' : 'ring-slate-200'}`}>
                    <label className="flex items-center gap-2 text-sm font-semibold text-slate-800">
                      <input type="checkbox" checked={e.enabled} onChange={(ev) => setEndpoint(i, { enabled: ev.target.checked })} className="rounded border-slate-300" />
                      {TYPE_LABEL[e.type]}
                    </label>
                    {e.enabled && (
                      <div className="mt-2 grid gap-2 sm:grid-cols-2">
                        <Field label="Path" htmlFor={`ep-${e.type}-path`} error={err(`endpoints.${i}.path`)}>
                          <TextInput id={`ep-${e.type}-path`} value={e.path} onChange={(ev) => setEndpoint(i, { path: ev.target.value })} placeholder="/api/v1/..." error={err(`endpoints.${i}.path`)} />
                        </Field>
                        <Field label="Items path (optional)" htmlFor={`ep-${e.type}-items`} hint="e.g. data.items — empty = automatic">
                          <TextInput id={`ep-${e.type}-items`} value={e.itemsPath} onChange={(ev) => setEndpoint(i, { itemsPath: ev.target.value })} />
                        </Field>
                        <div className="sm:col-span-2">
                          <Field label="Field mapping (optional)" htmlFor={`ep-${e.type}-map`} error={err(`endpoints.${i}.fieldMap`)} hint={`Fields: ${ERP_FIELDS[e.type].join(', ')} (required: ${REQUIRED_FIELDS[e.type].join(', ')})`}>
                            <textarea id={`ep-${e.type}-map`} rows={3} value={e.fieldMapText} onChange={(ev) => setEndpoint(i, { fieldMapText: ev.target.value })} className={textareaCls} placeholder={`externalId = id\n${REQUIRED_FIELDS[e.type][1]} = ${REQUIRED_FIELDS[e.type][1]}_name`} />
                          </Field>
                        </div>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </div>

        <div className="space-y-4">
          <Card title="Synchronisation">
            <Field label="Schedule" htmlFor="erp-interval">
              <SelectInput id="erp-interval" value={f.syncIntervalMinutes} onChange={(e) => set({ syncIntervalMinutes: Number(e.target.value) })}>
                {INTERVALS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </SelectInput>
            </Field>
            <fieldset className="mt-3">
              <legend className="text-sm font-medium text-slate-700">Create drafts automatically for</legend>
              <p className="text-xs text-slate-500">New or changed records become DRAFTS only. Someone still reviews and submits them.</p>
              <div className="mt-2 grid grid-cols-2 gap-1.5">
                {ERP_TYPES.filter((t) => ANNOUNCEABLE.includes(t.value)).map((t) => (
                  <label key={t.value} className="flex items-center gap-2 text-xs text-slate-700">
                    <input type="checkbox" checked={f.autoDraftTypes.includes(t.value)} onChange={() => toggleDraftType(t.value)} className="rounded border-slate-300" />
                    {t.short}
                  </label>
                ))}
              </div>
            </fieldset>
            <label className="mt-3 flex items-start gap-2 text-sm">
              <input type="checkbox" checked={f.translateToTelugu} onChange={(e) => set({ translateToTelugu: e.target.checked })} className="mt-1 rounded border-slate-300" />
              <span>Add a Telugu version with the AI assistant<span className="block text-xs text-slate-500">The translation must be reviewed before submission.</span></span>
            </label>
            <label className="mt-3 flex items-center gap-2 text-sm">
              <input type="checkbox" checked={f.isActive} onChange={(e) => set({ isActive: e.target.checked })} className="rounded border-slate-300" />
              Connection switched on
            </label>
          </Card>

          <Card>
            <div className="grid gap-2">
              <Button type="button" variant="secondary" onClick={runTest} loading={busy === 'test'} disabled={Boolean(busy)}>
                <Plug className="h-4 w-4" aria-hidden /> Test connection
              </Button>
              {test && (
                <p className={`flex items-start gap-1.5 rounded-lg px-3 py-2 text-xs ${test.ok ? 'bg-emerald-50 text-emerald-800' : 'bg-red-50 text-red-800'}`} role={test.ok ? 'status' : 'alert'}>
                  {test.ok ? <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden /> : <XCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />}
                  <span>{test.text}{test.ok && isRest && !test.verified ? ' (unsaved settings — save, then test again to mark the ERP as verified)' : ''}</span>
                </p>
              )}
              <Button type="button" onClick={save} loading={busy === 'save'} disabled={Boolean(busy)}>
                <Save className="h-4 w-4" aria-hidden /> {isNew ? 'Create connection' : 'Save changes'}
              </Button>
              {!isNew && (
                <Button type="button" variant="secondary" onClick={archive} loading={busy === 'archive'} disabled={Boolean(busy)} className="!text-red-700">
                  <Archive className="h-4 w-4" aria-hidden /> Archive connection
                </Button>
              )}
            </div>
            {isRest && <p className="mt-3 text-[11px] text-slate-500">A REST connection is shown as “verified live” only after a successful test of the saved settings. Changing the URL or credentials withdraws the verification.</p>}
          </Card>
        </div>
      </div>
    </div>
  );
}
