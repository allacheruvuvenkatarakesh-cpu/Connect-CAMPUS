import { AlertTriangle } from 'lucide-react';
import { categoryLabel, priorityLabel, statusMeta } from '../../utils/announcementMeta.js';

const pill = 'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset';

export function AnnouncementStatusBadge({ status }) {
  const m = statusMeta(status);
  return <span className={`${pill} ${m.cls}`}>{m.label}</span>;
}

export function CategoryBadge({ category }) {
  const emergency = category === 'emergency';
  return (
    <span className={`${pill} ${emergency ? 'bg-red-600 text-white ring-red-600' : 'bg-navy-50 text-navy-700 ring-navy-100'}`}>
      {emergency && <AlertTriangle className="h-3 w-3" aria-hidden />}
      {categoryLabel(category)}
    </span>
  );
}

export function PriorityBadge({ priority }) {
  if (priority === 'normal' || !priority) return null;
  const cls =
    priority === 'emergency' ? 'bg-red-50 text-red-700 ring-red-200' : priority === 'high' ? 'bg-orange-50 text-orange-700 ring-orange-200' : 'bg-slate-50 text-slate-500 ring-slate-200';
  return <span className={`${pill} ${cls}`}>{priorityLabel(priority)} priority</span>;
}
