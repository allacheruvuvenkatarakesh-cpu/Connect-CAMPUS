import { ArrowLeft, Ban, CheckCircle2, Info, Send, ShieldAlert, XCircle } from 'lucide-react';
import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { emergencyApi } from '../../api/endpoints.js';
import { AlertPreview, EmergencyStatusBadge, SeverityBadge } from '../../components/emergency/AlertBits.jsx';
import DeliveryBadge from '../../components/led/DeliveryBadge.jsx';
import { Card } from '../../components/ui/Card.jsx';
import Dialog from '../../components/ui/Dialog.jsx';
import { Button, Field, TextInput } from '../../components/ui/Form.jsx';
import { ErrorState, LoadingState } from '../../components/ui/States.jsx';
import { useToast } from '../../components/ui/ToastContext.js';
import { useApi } from '../../hooks/useApi.js';
import { useLiveEvent } from '../../realtime/RealtimeContext.js';
import { formatDateTime, humanize } from '../../utils/format.js';

/**
 * EMERGENCY ALERT REVIEW / APPROVAL  —  /emergency/:id
 * Everyone with access sees the alert, its LED preview, deliveries and full history.
 * Approvers authorise (optionally publishing immediately) or reject; operators publish;
 * authorised users cancel. Buttons follow the server's `actions`, and the server re-checks.
 */
const ACTION_LABEL = { created: 'Created', approved: 'Authorised', self_approved: 'Authorised by its creator', rejected: 'Rejected', published: 'Published', activated: 'Started', delivery: 'Delivery', expired: 'Expired', cancelled: 'Cancelled' };

export default function EmergencyApprovalPage() {
  const { id } = useParams();
  const toast = useToast();
  const { data: a, error, loading, reload } = useApi((opts) => emergencyApi.get(id, opts), [id]);
  const [dialog, setDialog] = useState(null); // approve | reject | cancel | publish
  const [text, setText] = useState('');
  const [publishNow, setPublishNow] = useState(true);
  const [busy, setBusy] = useState(false);
  useLiveEvent(['emergency:approved', 'emergency:rejected', 'emergency:published', 'emergency:activated', 'emergency:expired', 'emergency:cancelled', 'delivery:update'], (p) => {
    if (!p?.id || p.id === id || p.emergencyAlertId === id) reload();
  });

  if (loading) return <LoadingState label="Loading alert…" />;
  if (error) return <ErrorState error={error} onRetry={reload} />;

  const open = (kind) => {
    setText('');
    setPublishNow(true);
    setDialog(kind);
  };
  const run = async () => {
    setBusy(true);
    try {
      if (dialog === 'approve') {
        const { data } = await emergencyApi.approve(id, { comment: text.trim(), publishNow }); // the server publishes only if you may publish
        toast.success(data.status === 'active' ? 'Authorised and LIVE on the screens.' : data.status === 'scheduled' ? 'Authorised and published — starts at its start time.' : 'Authorised. An LED Operator can publish it now.');
      } else if (dialog === 'reject') {
        await emergencyApi.reject(id, text.trim());
        toast.success('Alert rejected.');
      } else if (dialog === 'publish') {
        const { data } = await emergencyApi.publish(id);
        toast.success(data.status === 'active' ? 'Emergency alert is LIVE.' : 'Published — it starts at its start time.');
      } else if (dialog === 'cancel') {
        await emergencyApi.cancel(id, text.trim());
        toast.success('Alert cancelled. Screens returned to their normal content.');
      }
      setDialog(null);
      reload();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };

  const needsReason = dialog === 'reject' || dialog === 'cancel';
  const dims = a.targetScreens.find((s) => s.dimensions)?.dimensions;

  return (
    <div className="space-y-4 pb-24 md:pb-0">
      <Link to="/emergency" className="inline-flex items-center gap-1 text-sm font-medium text-navy-700 hover:underline">
        <ArrowLeft className="h-4 w-4" aria-hidden /> Emergency alerts
      </Link>
      <div className="flex flex-wrap items-center gap-2">
        <SeverityBadge severity={a.severity} />
        <EmergencyStatusBadge status={a.status} />
        {a.selfApproved && <span className="rounded-full bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-800 ring-1 ring-amber-200">Self-authorised (critical)</span>}
      </div>
      <h1 className="text-xl font-bold text-slate-900 sm:text-2xl">{a.title}</h1>

      <div className="grid gap-4 lg:grid-cols-5">
        <div className="space-y-4 lg:col-span-3">
          <Card title="On the screens">
            <AlertPreview title={a.title} message={a.message} severity={a.severity} dimensions={dims} />
            <p className="mt-3 text-sm text-slate-700">{a.message}</p>
          </Card>

          <Card title="Details">
            <dl className="divide-y divide-slate-100 text-sm">
              {[
                ['Screens', a.targetScreens.map((s) => s.name).join(', ')],
                ['Starts', formatDateTime(a.startAt)],
                ['Expires', formatDateTime(a.endAt)],
                ['Created by', `${a.createdBy?.name || ''} · ${formatDateTime(a.createdAt)}`],
                ['Authorised by', a.approvedBy ? `${a.approvedBy.name} · ${formatDateTime(a.approvedAt)}${a.approvalComment ? ` — “${a.approvalComment}”` : ''}` : null],
                ['Rejected', a.rejectedBy ? `${a.rejectedBy.name}: ${a.rejectionReason}` : null],
                ['Published by', a.publishedBy ? `${a.publishedBy.name} · ${formatDateTime(a.publishedAt)}` : null],
                ['Cancelled', a.cancelledBy ? `${a.cancelledBy.name} · ${formatDateTime(a.cancelledAt)} — ${a.cancelReason}` : null],
              ]
                .filter(([, v]) => v)
                .map(([k, v]) => (
                  <div key={k} className="flex items-start justify-between gap-4 py-2">
                    <dt className="text-slate-500">{k}</dt>
                    <dd className="text-right font-medium text-slate-800">{v}</dd>
                  </div>
                ))}
            </dl>
          </Card>

          <Card title="Deliveries">
            {a.deliveries.length === 0 && <p className="text-sm text-slate-500">Not published yet.</p>}
            <ul className="divide-y divide-slate-100">
              {a.deliveries.map((d) => (
                <li key={d._id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
                  <span className="min-w-0">
                    <span className="block font-medium text-slate-800">{d.screen?.name}</span>
                    <span className="block text-xs text-slate-500">{formatDateTime(d.createdAt)} · {humanize(d.trigger)}{d.errorMessage ? ` · ${d.errorMessage}` : ''}</span>
                  </span>
                  <DeliveryBadge state={d.state} label={d.stateLabel} isSimulated={d.isSimulated} />
                </li>
              ))}
            </ul>
            <p className="mt-2 flex items-start gap-1.5 text-xs text-slate-500"><Info className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />Only acknowledgements count. A physical screen shows “displayed” only if its controller confirms it.</p>
          </Card>
        </div>

        <div className="space-y-4 lg:col-span-2">
          <Card title="Actions">
            <div className="flex flex-col gap-2">
              {a.actions.canApprove && <Button onClick={() => open('approve')} variant="success"><CheckCircle2 className="h-4 w-4" aria-hidden /> Authorise</Button>}
              {a.actions.canReject && <Button onClick={() => open('reject')} variant="secondary"><XCircle className="h-4 w-4" aria-hidden /> Reject</Button>}
              {a.actions.canPublish && <Button onClick={() => open('publish')} className="!bg-red-600 hover:!bg-red-700"><Send className="h-4 w-4" aria-hidden /> Publish to screens now</Button>}
              {a.actions.canCancel && <Button onClick={() => open('cancel')} variant="danger"><Ban className="h-4 w-4" aria-hidden /> Cancel alert</Button>}
              {!Object.values(a.actions).some(Boolean) && <p className="text-sm text-slate-500">No action available to you for this alert.</p>}
              {a.status === 'pending_approval' && !a.actions.canApprove && a.actions.canReject && (
                <p className="flex items-start gap-1.5 text-xs text-amber-800"><ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />You created this alert; another approver must authorise it (only CRITICAL alerts can be self-authorised).</p>
              )}
            </div>
          </Card>

          <Card title="History">
            <ol className="space-y-2 border-l-2 border-slate-200 pl-4 text-sm">
              {a.events.map((e, i) => (
                <li key={i}>
                  <span className="font-medium text-slate-800">{ACTION_LABEL[e.action] || humanize(e.action)}</span>
                  <span className="text-xs text-slate-500"> · {formatDateTime(e.at)}{e.by ? ` · ${e.by.name}` : ' · system'}</span>
                  {e.detail && <span className="block text-xs text-slate-600">{e.detail}</span>}
                </li>
              ))}
            </ol>
          </Card>
        </div>
      </div>

      <Dialog
        open={Boolean(dialog)}
        title={{ approve: 'Authorise this emergency alert?', reject: 'Reject this alert?', publish: 'Publish to all target screens now?', cancel: 'Cancel this alert?' }[dialog] || ''}
        onClose={() => setDialog(null)}
        footer={
          <>
            <Button variant="secondary" onClick={() => setDialog(null)}>Back</Button>
            <Button variant={dialog === 'approve' ? 'success' : 'danger'} loading={busy} disabled={needsReason && text.trim().length < 3} onClick={run}>
              {{ approve: 'Authorise', reject: 'Reject', publish: 'Publish now', cancel: 'Cancel alert' }[dialog]}
            </Button>
          </>
        }
      >
        <div className="space-y-3 text-sm text-slate-600">
          {dialog === 'publish' && <p>It takes over {a.targetScreens.length} screen(s) until {formatDateTime(a.endAt)}. Scheduled content is paused, not deleted, and returns afterwards.</p>}
          {dialog === 'cancel' && <p>The alert leaves every screen now and the previous content returns.</p>}
          {dialog !== 'publish' && (
            <Field label={needsReason ? 'Reason (required)' : 'Comment (optional)'}>
              <TextInput value={text} onChange={(e) => setText(e.target.value)} maxLength={500} autoFocus />
            </Field>
          )}
          {dialog === 'approve' && (
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={publishNow} onChange={(e) => setPublishNow(e.target.checked)} /> Publish immediately after authorising
            </label>
          )}
        </div>
      </Dialog>
    </div>
  );
}
