import { AlertTriangle, ArrowLeft, EyeOff, FilePlus2, Info, RotateCcw } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { erpApi } from '../../api/endpoints.js';
import { PERM } from '../../auth/permissions.js';
import { useAuth } from '../../auth/useAuth.js';
import { AnnouncementStatusBadge } from '../../components/announcements/AnnouncementBadges.jsx';
import LedPreview from '../../components/announcements/LedPreview.jsx';
import { MockBanner, MockTag, RecordStatusBadge } from '../../components/erp/ErpBits.jsx';
import { Card } from '../../components/ui/Card.jsx';
import { Button, Notice } from '../../components/ui/Form.jsx';
import { ErrorState, LoadingState } from '../../components/ui/States.jsx';
import { useToast } from '../../components/ui/ToastContext.js';
import { TYPE_LABEL, recordFields, recordTitle } from '../../erp/erpMeta.js';
import { useApi } from '../../hooks/useApi.js';
import { formatDateTime } from '../../utils/format.js';

/**
 * ERP RECORD — /erp/records/:id
 * The validated data, why it is invalid (if it is), a preview of the announcement draft it would
 * make, and the approval status of drafts already made. "Create draft" makes a DRAFT only.
 */
export default function ErpRecordDetailPage() {
  const { id } = useParams();
  const { can } = useAuth();
  const toast = useToast();
  const canDraft = can([PERM.ERP_MANAGE, PERM.ANN_CREATE]);
  const canManage = can(PERM.ERP_MANAGE);
  const { data, error, loading, reload } = useApi((opts) => erpApi.record(id, opts), [id]);
  const [translate, setTranslate] = useState(false);
  const [busy, setBusy] = useState('');
  const [msg, setMsg] = useState(null);

  const preview = data?.preview;
  const ledItem = useMemo(
    () => (preview ? { title: preview.title, contentType: 'scrolling_text', content: { text: preview.displayText }, displaySettings: { textColor: '#FFD400', backgroundColor: '#000000', fontSizePx: 40, durationSeconds: 30, scrollSpeed: 5, animation: 'scroll_left' } } : null),
    [preview],
  );

  if (loading) return <LoadingState label="Loading record…" />;
  if (error) return <ErrorState error={error} onRetry={reload} />;
  const r = data.record;

  const createDraft = async () => {
    setBusy('draft');
    setMsg(null);
    try {
      const { data: res } = await erpApi.createDraft(id, { translate });
      toast.success('Draft created. Review it, then submit it for approval.');
      setMsg({ ok: true, id: res.announcement._id, aiReview: res.announcement.generatedByAI, warnings: res.warnings });
      reload();
    } catch (e) {
      setMsg({ ok: false, text: e.message });
    } finally {
      setBusy('');
    }
  };
  const toggleIgnore = async () => {
    setBusy('ignore');
    try {
      await erpApi.ignore(id, !r.ignored);
      reload();
    } catch (e) {
      setMsg({ ok: false, text: e.message });
    } finally {
      setBusy('');
    }
  };

  return (
    <div className="space-y-4 pb-20 md:pb-0">
      <Link to="/erp/records" className="inline-flex items-center gap-1 text-sm font-medium text-navy-700 hover:underline"><ArrowLeft className="h-4 w-4" aria-hidden /> Imported records</Link>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="text-xs font-medium uppercase tracking-wide text-slate-500">{TYPE_LABEL[r.type]}</p>
          <h1 className="text-xl font-bold text-slate-900 sm:text-2xl">{recordTitle(r)}</h1>
          <p className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500">
            {r.externalId} · version {r.version} · {r.connection?.name} {data.connectionMock && <MockTag />}
          </p>
        </div>
        <RecordStatusBadge status={r.status} ignored={r.ignored} />
      </div>
      {data.connectionMock && <MockBanner>This record is MOCK sample data. A draft made from it is titled “[MOCK]” and must not be approved as a real notice.</MockBanner>}
      {r.changedSinceDraft && (
        <p className="flex items-start gap-2 rounded-lg bg-amber-50 px-3 py-2.5 text-sm text-amber-900 ring-1 ring-amber-200"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden /> The ERP data changed (or was removed) after the last draft was made. Check the draft below before it is approved or published.</p>
      )}

      <div className="grid gap-4 lg:grid-cols-5">
        <div className="space-y-4 lg:col-span-2">
          <Card title="Data from the ERP">
            {r.status === 'invalid' ? (
              <div className="space-y-1.5">
                <p className="text-sm font-medium text-red-700">This record was rejected:</p>
                <ul className="list-disc space-y-0.5 pl-5 text-sm text-red-700">{r.validationErrors.map((e) => <li key={`${e.field}${e.message}`}><code>{e.field}</code> {e.message}</li>)}</ul>
                <p className="text-xs text-slate-500">Fix it in the ERP (or the field mapping) and sync again. Invalid data never becomes an announcement.</p>
              </div>
            ) : (
              <dl className="divide-y divide-slate-100 text-sm">
                {recordFields(r.type, r.data).map(([k, v]) => (
                  <div key={k} className="flex gap-3 py-1.5">
                    <dt className="w-36 shrink-0 text-slate-500">{k}</dt>
                    <dd className="min-w-0 break-words text-slate-900">{v}</dd>
                  </div>
                ))}
              </dl>
            )}
            {r.department && <p className="mt-2 text-xs text-slate-500">Matched department: {r.department.code} — {r.department.name}</p>}
            <p className="mt-2 text-xs text-slate-400">First imported {formatDateTime(r.firstSeenAt)} · last seen {formatDateTime(r.lastSeenAt)}</p>
          </Card>

          {(data.announcement || data.draftHistory.length > 0) && (
            <Card title="Announcements from this record">
              <ul className="space-y-2">
                {data.draftHistory.map((h) => (
                  <li key={h._id} className="flex flex-wrap items-center gap-2 text-sm">
                    <AnnouncementStatusBadge status={h.status} />
                    <Link to={`/announcements/${h._id}`} className="font-medium text-navy-700 hover:underline">{h.title}</Link>
                    <span className="text-xs text-slate-500">from v{h.version}</span>
                  </li>
                ))}
              </ul>
              <p className="mt-2 text-[11px] text-slate-400">Approval and publishing follow the normal workflow (Principal approves, an operator publishes).</p>
            </Card>
          )}
        </div>

        <div className="space-y-4 lg:col-span-3">
          <Card title="Announcement draft preview">
            {!preview ? (
              <p className="text-sm text-slate-600">{data.problems[0]}</p>
            ) : (
              <div className="space-y-3">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Title</p>
                  <p className="font-semibold text-slate-900">{preview.title}</p>
                </div>
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Description</p>
                  <p className="whitespace-pre-wrap text-sm text-slate-700">{preview.description}</p>
                </div>
                {ledItem && <LedPreview item={ledItem} screens={[]} />}
                <dl className="grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
                  <div><dt className="text-slate-400">Category</dt><dd className="font-medium text-slate-800">{preview.category}</dd></div>
                  <div><dt className="text-slate-400">Audience</dt><dd className="font-medium capitalize text-slate-800">{preview.audience}</dd></div>
                  <div><dt className="text-slate-400">Departments</dt><dd className="font-medium text-slate-800">{preview.departments.map((d) => d.code).join(', ') || '—'}</dd></div>
                  <div><dt className="text-slate-400">Screens</dt><dd className="font-medium text-slate-800">{preview.screens.map((s) => s.name).join(', ') || '—'}</dd></div>
                  <div><dt className="text-slate-400">Shown from</dt><dd className="font-medium text-slate-800">{preview.startAt.replace('T', ' ')}</dd></div>
                  <div><dt className="text-slate-400">Until</dt><dd className="font-medium text-slate-800">{preview.endAt ? preview.endAt.replace('T', ' ') : 'Not set'}</dd></div>
                </dl>
                {preview.missing.length > 0 && (
                  <div className="rounded-lg bg-sky-50 p-3 text-xs text-sky-900 ring-1 ring-sky-200">
                    <p className="flex items-center gap-1.5 font-medium"><Info className="h-3.5 w-3.5" aria-hidden /> Not in the ERP data — add it in the draft if needed:</p>
                    <ul className="mt-1 list-disc pl-5">{preview.missing.map((m) => <li key={m}>{m}</li>)}</ul>
                  </div>
                )}
                {data.problems.length > 0 && <ul className="space-y-1 text-xs text-amber-800">{data.problems.map((p) => <li key={p}>• {p}</li>)}</ul>}
              </div>
            )}
          </Card>

          {(canDraft || canManage) && (
            <Card>
              {msg && (msg.ok ? (
                <Notice type="success">
                  Draft created — it is NOT submitted. <Link to={msg.aiReview ? `/announcements/ai?id=${msg.id}` : `/announcements/${msg.id}`} className="font-semibold underline">Open the draft</Link> to review{msg.aiReview ? ' the Telugu translation' : ''} and submit it.
                  {msg.warnings?.length > 0 && <ul className="mt-1 list-disc pl-5 text-xs">{msg.warnings.map((w) => <li key={w}>{w}</li>)}</ul>}
                </Notice>
              ) : (
                <Notice type="error">{msg.text}</Notice>
              ))}
              <div className="mt-2 flex flex-wrap items-center gap-3">
                {canDraft && preview && (
                  <>
                    <label className="flex items-center gap-2 text-sm text-slate-700">
                      <input type="checkbox" checked={translate} onChange={(e) => setTranslate(e.target.checked)} className="rounded border-slate-300" />
                      Add Telugu (AI)
                    </label>
                    <Button type="button" onClick={createDraft} loading={busy === 'draft'} disabled={Boolean(busy) || !data.eligible}>
                      <FilePlus2 className="h-4 w-4" aria-hidden /> Create announcement draft
                    </Button>
                  </>
                )}
                {canManage && (
                  <Button type="button" variant="secondary" onClick={toggleIgnore} loading={busy === 'ignore'} disabled={Boolean(busy)}>
                    {r.ignored ? <RotateCcw className="h-4 w-4" aria-hidden /> : <EyeOff className="h-4 w-4" aria-hidden />} {r.ignored ? 'Stop ignoring' : 'Ignore record'}
                  </Button>
                )}
              </div>
              <p className="mt-2 text-[11px] text-slate-500">ERP data never publishes anything. A draft goes to the Principal only when someone submits it.</p>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
