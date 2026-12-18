import { AlertTriangle, ArrowLeft, CalendarClock, CheckCircle2, Info, MapPin, Monitor, User, XCircle } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { approvalsApi } from '../../api/endpoints.js';
import { roleLabel } from '../../auth/permissions.js';
import { AnnouncementStatusBadge, CategoryBadge, PriorityBadge } from '../../components/announcements/AnnouncementBadges.jsx';
import LedPreview from '../../components/announcements/LedPreview.jsx';
import AiInfoCard from '../../components/ai/AiInfoCard.jsx';
import { ErpSourceCard } from '../../components/erp/ErpBits.jsx';
import { Card } from '../../components/ui/Card.jsx';
import Dialog from '../../components/ui/Dialog.jsx';
import { Button, Field, Notice } from '../../components/ui/Form.jsx';
import { EmptyState, ErrorState, LoadingState } from '../../components/ui/States.jsx';
import { useToast } from '../../components/ui/ToastContext.js';
import { useApi } from '../../hooks/useApi.js';
import { useLiveEvent } from '../../realtime/RealtimeContext.js';
import { approvalActionMeta, categoryLabel } from '../../utils/announcementMeta.js';
import { formatCollege } from '../../utils/datetime.js';
import { timeAgo } from '../../utils/format.js';

const QUICK_REASONS = [
  'Please correct the date or time.',
  'Message is unclear or has spelling mistakes.',
  'Wrong screens selected for this audience.',
  'Duplicate of an existing announcement.',
  'Needs department head confirmation first.',
];

function durationText(startAt, endAt) {
  if (!startAt || !endAt) return '';
  const hours = Math.round((new Date(endAt) - new Date(startAt)) / 3600e3);
  if (hours < 48) return `${hours} hour${hours === 1 ? '' : 's'}`;
  return `${Math.round(hours / 24)} days`;
}

const textareaCls =
  'w-full rounded-lg border bg-white px-3 py-2.5 text-sm outline-none focus:ring-2 border-slate-200 focus:border-navy-500 focus:ring-navy-100';

export default function AnnouncementReviewPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  const review = useApi((opts) => approvalsApi.review(id, opts), [id]);
  const [dialog, setDialog] = useState(null); // 'approve' | 'reject'
  const [comment, setComment] = useState('');
  const [reason, setReason] = useState('');
  const [reasonError, setReasonError] = useState('');
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState('');

  // Someone else decided while this page was open → refresh.
  useLiveEvent(['announcement:approved', 'announcement:rejected'], (p) => {
    if (p.id === id && !busy) {
      toast.success(`This announcement was just ${p.status}.`);
      review.reload();
    }
  });

  if (review.loading) return <LoadingState label="Loading announcement…" />;
  if (review.error) {
    return review.error.status === 404 ? (
      <EmptyState title="Announcement not found">
        <Link to="/approvals/pending" className="rounded-lg bg-navy-900 px-4 py-2 text-sm font-medium text-white">Back to queue</Link>
      </EmptyState>
    ) : (
      <ErrorState error={review.error} onRetry={review.reload} />
    );
  }

  const { announcement: a, approvalHistory, reviewBlockedReason } = review.data;
  const canDecide = a.actions?.canApprove;

  const close = () => {
    setDialog(null);
    setReasonError('');
  };

  const doApprove = async () => {
    setBusy(true);
    setActionError('');
    try {
      await approvalsApi.approve(a._id, comment.trim());
      toast.success(a.isEmergency ? 'Emergency alert authorised. Operators have been notified.' : 'Approved. The author and LED operators have been notified.');
      close();
      navigate('/approvals/pending', { replace: true });
    } catch (err) {
      setActionError(err.message);
      close();
      review.reload();
    } finally {
      setBusy(false);
    }
  };

  const doReject = async () => {
    const r = reason.trim();
    if (r.length < 5) {
      setReasonError('Explain the reason in at least 5 characters so the author can fix it.');
      return;
    }
    setBusy(true);
    setActionError('');
    try {
      await approvalsApi.reject(a._id, r);
      toast.success('Rejected. The author has been notified with your reason.');
      close();
      navigate('/approvals/pending', { replace: true });
    } catch (err) {
      setReasonError(err.details?.[0]?.message || err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4 pb-24 lg:pb-0">
      <Link to="/approvals/pending" className="inline-flex items-center gap-1 text-sm font-medium text-navy-700 hover:underline">
        <ArrowLeft className="h-4 w-4" aria-hidden /> Pending approvals
      </Link>

      <div>
        <div className="flex flex-wrap gap-1.5">
          <AnnouncementStatusBadge status={a.status} />
          <CategoryBadge category={a.category} />
          <PriorityBadge priority={a.priority} />
        </div>
        <h1 className="mt-2 break-words text-xl font-bold text-slate-900 sm:text-2xl">{a.title}</h1>
        <p className="mt-1 flex flex-wrap items-center gap-x-3 text-sm text-slate-500">
          <span className="inline-flex items-center gap-1"><User className="h-4 w-4" aria-hidden />{a.createdBy?.name} ({roleLabel(a.createdBy?.role)})</span>
          {a.submittedAt && <span>submitted {formatCollege(a.submittedAt)} ({timeAgo(a.submittedAt)})</span>}
          <span>revision {a.revision}</span>
        </p>
      </div>

      {a.isEmergency && a.status === 'pending' && (
        <p className="flex items-start gap-2 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-800 ring-1 ring-red-200">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
          Emergency alert. Once authorised and published it overrides normal content on the selected screens.
        </p>
      )}
      {actionError && <Notice type="error" onClose={() => setActionError('')}>{actionError}</Notice>}

      <div className="grid gap-4 lg:grid-cols-5">
        <div className="space-y-4 lg:col-span-3">
          <ErpSourceCard announcement={a} />
          <AiInfoCard announcement={a} />
          <Card title="LED preview">
            <LedPreview item={a} screens={a.targetScreens} />
          </Card>
          <Card title="Message">
            <p className="whitespace-pre-wrap text-base text-slate-900">{a.content?.text}</p>
            {a.description && (
              <>
                <h3 className="mt-4 text-xs font-semibold uppercase tracking-wide text-slate-500">Notes from the author</h3>
                <p className="mt-1 whitespace-pre-wrap text-sm text-slate-700">{a.description}</p>
              </>
            )}
          </Card>
          <Card title={`Selected LED screens (${a.targetScreens?.length || 0})`}>
            <ul className="grid gap-2 sm:grid-cols-2">
              {a.targetScreens?.map((s) => (
                <li key={s._id} className="rounded-xl bg-slate-50 p-3 text-sm ring-1 ring-slate-200">
                  <p className="flex items-center gap-1.5 font-medium text-slate-800"><Monitor className="h-4 w-4 text-navy-600" aria-hidden />{s.name}</p>
                  <p className="mt-0.5 flex items-center gap-1 text-xs text-slate-500"><MapPin className="h-3 w-3" aria-hidden />{[s.building, s.location].filter(Boolean).join(' · ') || 'No location'}</p>
                  <p className="text-xs text-slate-500">
                    {s.dimensions?.widthPx}×{s.dimensions?.heightPx}px{s.isDemo ? ' · demo (simulated)' : ''}{s.isActive === false ? ' · INACTIVE' : ''}
                  </p>
                </li>
              ))}
            </ul>
          </Card>
        </div>

        <div className="space-y-4 lg:col-span-2">
          <Card title="Schedule">
            <dl className="space-y-2 text-sm">
              <div className="flex items-center justify-between gap-2"><dt className="text-slate-500">Starts</dt><dd className="font-medium text-slate-900">{formatCollege(a.startAt)}</dd></div>
              <div className="flex items-center justify-between gap-2"><dt className="text-slate-500">Ends</dt><dd className="font-medium text-slate-900">{formatCollege(a.endAt)}</dd></div>
              <div className="flex items-center justify-between gap-2"><dt className="text-slate-500">Runs for</dt><dd className="font-medium text-slate-900">{durationText(a.startAt, a.endAt)}</dd></div>
              <div className="flex items-center justify-between gap-2"><dt className="text-slate-500">On screen per rotation</dt><dd className="font-medium text-slate-900">{a.displaySettings?.durationSeconds}s</dd></div>
              <p className="flex items-center gap-1 pt-1 text-xs text-slate-500"><CalendarClock className="h-3.5 w-3.5" aria-hidden />Times in {a.timezone}</p>
            </dl>
          </Card>

          {/* Decision panel: sticky bar on phones, card on desktop */}
          <Card title="Decision" className="hidden lg:block">
            <DecisionBody a={a} blocked={reviewBlockedReason} canDecide={canDecide} onApprove={() => setDialog('approve')} onReject={() => setDialog('reject')} />
          </Card>

          <Card title="Approval history">
            {approvalHistory.length === 0 ? (
              <p className="text-sm text-slate-500">No history yet.</p>
            ) : (
              <ol className="relative space-y-4 border-l border-slate-200 pl-5">
                {approvalHistory.map((e) => {
                  const m = approvalActionMeta(e.action);
                  return (
                    <li key={e._id} className="relative">
                      <span className="absolute -left-[25px] top-1 h-2.5 w-2.5 rounded-full bg-navy-600 ring-4 ring-white" aria-hidden />
                      <span className={`rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${m.cls}`}>{m.label}</span>
                      <p className="mt-1 text-xs text-slate-600">
                        {e.reviewedBy?.name}{e.reviewedBy?.role ? ` (${roleLabel(e.reviewedBy.role)})` : ''} · {e.fromStatus} → {e.toStatus}
                      </p>
                      {e.reason && <p className="text-xs text-red-700">Reason: {e.reason}</p>}
                      {e.comment && <p className="text-xs text-slate-600">Comment: {e.comment}</p>}
                      <p className="text-xs text-slate-400">{formatCollege(e.at)}</p>
                    </li>
                  );
                })}
              </ol>
            )}
          </Card>
        </div>
      </div>

      {/* Mobile sticky decision bar */}
      <div className="pb-safe fixed inset-x-0 bottom-16 z-20 border-t border-slate-200 bg-white p-3 lg:hidden">
        <DecisionBody compact a={a} blocked={reviewBlockedReason} canDecide={canDecide} onApprove={() => setDialog('approve')} onReject={() => setDialog('reject')} />
      </div>

      <Dialog
        open={dialog === 'approve'}
        title={a.isEmergency ? 'Authorise emergency alert' : 'Approve announcement'}
        onClose={close}
        footer={
          <>
            <Button variant="secondary" onClick={close}>Cancel</Button>
            <Button variant="success" loading={busy} onClick={doApprove}>
              <CheckCircle2 className="h-4 w-4" aria-hidden /> {a.isEmergency ? 'Authorise' : 'Approve'}
            </Button>
          </>
        }
      >
        <p className="mb-3 text-sm text-slate-600">
          Approve <strong>{a.title}</strong> ({categoryLabel(a.category)}) for {a.targetScreens?.length} screen(s) from {formatCollege(a.startAt)} to{' '}
          {formatCollege(a.endAt)}? LED operators will be notified that it is ready to publish.
        </p>
        <Field label="Comment for the author (optional)" htmlFor="ap-comment">
          <textarea id="ap-comment" rows={2} maxLength={500} value={comment} onChange={(e) => setComment(e.target.value)} className={textareaCls} />
        </Field>
      </Dialog>

      <Dialog
        open={dialog === 'reject'}
        title="Reject announcement"
        onClose={close}
        footer={
          <>
            <Button variant="secondary" onClick={close}>Cancel</Button>
            <Button variant="danger" loading={busy} onClick={doReject}>
              <XCircle className="h-4 w-4" aria-hidden /> Reject
            </Button>
          </>
        }
      >
        <p className="mb-3 text-sm text-slate-600">The author sees your reason, can fix the announcement and submit it again.</p>
        <div className="mb-2 flex flex-wrap gap-1.5">
          {QUICK_REASONS.map((q) => (
            <button key={q} type="button" onClick={() => { setReason(q); setReasonError(''); }} className="rounded-full bg-slate-100 px-2.5 py-1 text-xs text-slate-700 hover:bg-slate-200">
              {q}
            </button>
          ))}
        </div>
        <Field label="Reason (required)" htmlFor="rj-reason" error={reasonError} hint={`${reason.length}/500`}>
          <textarea
            id="rj-reason"
            rows={3}
            maxLength={500}
            value={reason}
            onChange={(e) => { setReason(e.target.value); setReasonError(''); }}
            aria-invalid={Boolean(reasonError)}
            className={textareaCls}
          />
        </Field>
      </Dialog>
    </div>
  );
}

function DecisionBody({ a, blocked, canDecide, onApprove, onReject, compact = false }) {
  if (a.status !== 'pending') {
    return (
      <p className="flex items-start gap-2 text-sm text-slate-600">
        <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
        Already {a.status}
        {a.approvedBy ? ` by ${a.approvedBy.name}` : a.rejectedBy ? ` by ${a.rejectedBy.name}` : ''}.
        {a.rejectionReason ? ` Reason: ${a.rejectionReason}` : ''}
      </p>
    );
  }
  if (!canDecide) {
    return (
      <p className="flex items-start gap-2 text-sm text-amber-800">
        <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
        {blocked?.message || 'You cannot review this announcement.'}
      </p>
    );
  }
  return (
    <div className={compact ? 'flex gap-2' : 'space-y-2'}>
      {!compact && <p className="text-sm text-slate-600">Check the preview, screens and schedule, then decide.</p>}
      <Button variant="success" onClick={onApprove} className={compact ? 'flex-1' : 'w-full'}>
        <CheckCircle2 className="h-4 w-4" aria-hidden /> {a.isEmergency ? 'Authorise' : 'Approve'}
      </Button>
      <Button variant="danger" onClick={onReject} className={compact ? 'flex-1' : 'w-full'}>
        <XCircle className="h-4 w-4" aria-hidden /> Reject
      </Button>
    </div>
  );
}
