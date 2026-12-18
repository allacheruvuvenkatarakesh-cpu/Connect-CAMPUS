import { isDbConnected } from '../config/db.js';
import { expireDueAnnouncements } from './announcementService.js';
import { runDisplaySchedule } from './ledService.js';

let timer = null;

/**
 * Every minute, mark announcements whose end time has passed as EXPIRED, and (Phase 5)
 * activate scheduled display content / expire ended display content.
 * (Reads also expire due items on demand, so the UI is current even between runs.)
 */
export function startAnnouncementExpiryJob(intervalMs = 30_000) {
  if (timer) return timer;
  const tick = async () => {
    if (!isDbConnected()) return;
    try {
      const n = await expireDueAnnouncements();
      if (n) console.log(`[expiry] ${n} announcement(s) marked expired`);
      // Phase 5: start scheduled content, expire ended content, re-sync open display pages.
      const r = await runDisplaySchedule();
      if (r.activated || r.expiredContent) console.log(`[schedule] activated ${r.activated}, expired ${r.expiredContent} display item(s)`);
    } catch (err) {
      console.error('[expiry] Failed:', err.message);
    }
  };
  timer = setInterval(tick, intervalMs);
  timer.unref();
  return timer;
}

export function stopAnnouncementExpiryJob() {
  if (timer) clearInterval(timer);
  timer = null;
}
