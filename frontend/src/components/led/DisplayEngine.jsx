import { useEffect, useMemo, useState } from 'react';
import LedDisplay, { resolveSettings } from './LedDisplay.jsx';

const PRIORITY = { low: 1, normal: 2, high: 3, emergency: 100 };
const SEVERITY = { critical: 4, high: 3, medium: 2, low: 1 };

/** Tier: 4 emergency · 3 high priority · 2 scheduled · 1 normal (mirrors backend priorityQueueService). */
export function tierOf(i) {
  if (i.isEmergency || i.source === 'emergency') return 4;
  if (i.priority === 'high') return 3;
  if (i.source === 'schedule') return 2;
  return 1;
}

/**
 * What is playing right now — the browser copy of the backend priority queue, so the display
 * switches exactly on time even with no network:
 *  1. only items whose start/end window contains now
 *  2. any live emergency → ONLY emergencies play (others are hidden, not removed; they come back
 *     by themselves when the emergency ends)
 *  3. overlapping schedules that use the priority rule → only the highest schedule priority plays
 *  4. order: tier, severity, schedule priority, priority, newest
 */
export function currentItems(items, nowMs) {
  const live = items.filter((i) => (!i.startAt || new Date(i.startAt).getTime() <= nowMs) && (!i.endAt || new Date(i.endAt).getTime() > nowMs));
  const emergencies = live.filter((i) => tierOf(i) === 4);
  let playing;
  if (emergencies.length) {
    playing = emergencies;
  } else {
    const ruled = live.filter((i) => i.source === 'schedule' && i.conflictPolicy === 'priority');
    const top = ruled.length ? Math.max(...ruled.map((i) => Number(i.schedulePriority) || 0)) : null;
    playing = live.filter((i) => !(i.source === 'schedule' && i.conflictPolicy === 'priority') || (Number(i.schedulePriority) || 0) === top);
  }
  return [...playing].sort(
    (a, b) =>
      tierOf(b) - tierOf(a) ||
      (SEVERITY[b.severity] || 0) - (SEVERITY[a.severity] || 0) ||
      (Number(b.schedulePriority) || 0) - (Number(a.schedulePriority) || 0) ||
      (PRIORITY[b.priority] || 0) - (PRIORITY[a.priority] || 0) ||
      new Date(b.publishedAt || 0) - new Date(a.publishedAt || 0),
  );
}

const TRANSITION_CLASS = {
  fade: 'led-tr-fade',
  slide_left: 'led-tr-slide-left',
  slide_up: 'led-tr-slide-up',
  zoom: 'led-tr-zoom',
  none: '',
};

/**
 * Plays a playlist like a real LED controller would:
 *  - re-evaluates start/end windows every second (scheduled content starts/stops on time,
 *    even with no network)
 *  - rotates items using each item's display duration
 *  - animates the change with the item's transition
 * `clockOffsetMs` aligns the local clock with the server clock.
 */
export default function DisplayEngine({ items = [], dimensions, logoUrl, clockOffsetMs = 0, idle = null, onShowing }) {
  const [now, setNow] = useState(() => Date.now() + clockOffsetMs);
  const [index, setIndex] = useState(0);

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now() + clockOffsetMs), 1000);
    return () => clearInterval(t);
  }, [clockOffsetMs]);

  const playing = useMemo(() => currentItems(items, now), [items, now]);
  const key = playing.map((p) => p.id).join('|');
  const current = playing.length ? playing[index % playing.length] : null;

  // Reset rotation when the set of playing items changes.
  useEffect(() => setIndex(0), [key]);

  // Rotate by duration.
  useEffect(() => {
    if (playing.length <= 1 || !current) return undefined;
    const secs = Number(resolveSettings(current).durationSeconds) || 30;
    const t = setTimeout(() => setIndex((i) => (i + 1) % playing.length), secs * 1000);
    return () => clearTimeout(t);
  }, [current, playing.length]);

  useEffect(() => {
    onShowing?.(current);
  }, [current, onShowing]);

  if (!current) return idle;

  const transition = resolveSettings(current).transition;
  return (
    <div key={`${current.id}-${index}`} className={`h-full w-full ${TRANSITION_CLASS[transition] || ''}`}>
      <LedDisplay item={current} dimensions={dimensions} logoUrl={logoUrl} fill />
    </div>
  );
}
