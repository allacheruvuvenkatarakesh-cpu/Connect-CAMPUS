import { PRIORITY_TIERS, PRIORITY_WEIGHT, SEVERITY_RANK } from '../config/constants.js';

/**
 * PRIORITY QUEUE — decides what each screen shows at a given moment (pure; unit-tested).
 *
 * Tiers (higher wins):
 *   4 emergency   emergency alerts / emergency announcements
 *   3 high        announcements with priority "high"
 *   2 scheduled   content placed by a schedule occurrence
 *   1 normal      everything else published manually
 *
 * Rules, applied to the ACTIVE display items whose window contains `now`:
 *   1. Emergency override: if any tier-4 item is live, ONLY tier-4 items play (most severe first).
 *      Nothing else is removed or changed — it is only hidden while the emergency lasts. When the
 *      emergency expires or is cancelled, the same computation shows the scheduled/normal content
 *      again automatically ("restore").
 *   2. Priority rule for overlapping schedules: among live scheduled items whose schedules chose
 *      conflictPolicy "priority", only those with the highest schedule priority play.
 *   3. Remaining items rotate in order: tier, severity, schedule priority, announcement priority,
 *      most recently published.
 * The live display page runs the same rules in the browser (frontend DisplayEngine), so it
 * switches on time even if the network drops.
 */

export function tierOf(item) {
  const snap = item.snapshot || item;
  if (snap.isEmergency || item.source === 'emergency') return PRIORITY_TIERS.emergency;
  if (snap.priority === 'high') return PRIORITY_TIERS.high;
  if (item.source === 'schedule') return PRIORITY_TIERS.scheduled;
  return PRIORITY_TIERS.normal;
}

const severityOf = (item) => SEVERITY_RANK[(item.snapshot || item).severity] || 0;

export function inWindow(item, t) {
  return (!item.startAt || new Date(item.startAt).getTime() <= t) && (!item.endAt || new Date(item.endAt).getTime() > t);
}

export function compareItems(a, b) {
  return (
    tierOf(b) - tierOf(a) ||
    severityOf(b) - severityOf(a) ||
    (Number(b.schedulePriority) || 0) - (Number(a.schedulePriority) || 0) ||
    (PRIORITY_WEIGHT[(b.snapshot || b).priority] || 0) - (PRIORITY_WEIGHT[(a.snapshot || a).priority] || 0) ||
    new Date(b.publishedAt || 0) - new Date(a.publishedAt || 0)
  );
}

/**
 * @param items   DisplayContent-like objects ({ status, startAt, endAt, source, snapshot, ... })
 * @returns { nowPlaying, upcoming, emergencyOverride, suppressed }
 *   suppressed: live items hidden by an emergency or a higher-priority schedule (kept, not removed)
 */
export function resolvePlaylist(items, now = new Date(), { lookaheadMs = 24 * 3600 * 1000 } = {}) {
  const t = now.getTime();
  const active = items.filter((c) => (c.status ?? 'active') === 'active');
  const live = active.filter((c) => inWindow(c, t));

  const emergencies = live.filter((c) => tierOf(c) === PRIORITY_TIERS.emergency);
  let nowPlaying;
  if (emergencies.length) {
    nowPlaying = emergencies;
  } else {
    const ruled = live.filter((c) => c.source === 'schedule' && c.conflictPolicy === 'priority');
    const top = ruled.length ? Math.max(...ruled.map((c) => Number(c.schedulePriority) || 0)) : null;
    nowPlaying = live.filter((c) => !(c.source === 'schedule' && c.conflictPolicy === 'priority') || (Number(c.schedulePriority) || 0) === top);
  }
  nowPlaying = [...nowPlaying].sort(compareItems);
  const playingIds = new Set(nowPlaying.map((c) => String(c._id ?? c.id)));
  const suppressed = live.filter((c) => !playingIds.has(String(c._id ?? c.id)));
  const upcoming = active
    .filter((c) => c.startAt && new Date(c.startAt).getTime() > t && new Date(c.startAt).getTime() - t <= lookaheadMs)
    .sort((a, b) => new Date(a.startAt) - new Date(b.startAt));
  return { nowPlaying, upcoming, emergencyOverride: emergencies.length > 0, suppressed };
}
