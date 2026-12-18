/**
 * Phase 4 database migration (idempotent — safe to run more than once).
 *   1. users.canApproveAnnouncements = false where missing (Super Admins must be explicitly authorised).
 *   2. announcements.approvalComment = '' where missing.
 *   3. Reports announcements whose status is approved/scheduled/published but have no recorded
 *      approval (they would fail the new "approved before publish" rule). They are NOT changed
 *      automatically — review them, then reject/re-submit through the app.
 *   4. Builds new indexes for approvallogs and notifications.
 * Existing approval-log entries are never modified (the log is append-only).
 * Usage:  npm run migrate:phase4
 */
import mongoose from 'mongoose';
import { env } from '../src/config/env.js';
import { ApprovalLog, Notification, User } from '../src/models/index.js';

async function main() {
  console.log(`[migrate] Connecting to ${env.mongodbUri.replace(/\/\/[^@]*@/, '//***@')}`);
  await mongoose.connect(env.mongodbUri, { serverSelectionTimeoutMS: 8000 });
  const db = mongoose.connection;

  const r1 = await db.collection('users').updateMany({ canApproveAnnouncements: { $exists: false } }, { $set: { canApproveAnnouncements: false } });
  console.log(`[migrate] users.canApproveAnnouncements default: ${r1.modifiedCount}`);

  const r2 = await db.collection('announcements').updateMany({ approvalComment: { $exists: false } }, { $set: { approvalComment: '' } });
  console.log(`[migrate] announcements.approvalComment default: ${r2.modifiedCount}`);

  const orphans = await db
    .collection('announcements')
    .find({ isDeleted: { $ne: true }, status: { $in: ['approved', 'scheduled', 'published'] }, $or: [{ approvedAt: null }, { approvedBy: null }] })
    .project({ title: 1, status: 1 })
    .toArray();
  if (orphans.length) {
    console.warn(`[migrate] WARNING: ${orphans.length} announcement(s) are ${orphans.map((o) => o.status).join('/')} without a recorded approval:`);
    for (const o of orphans) console.warn(`           - ${o._id}  ${o.status}  "${o.title}"`);
    console.warn('[migrate] They keep working, but cannot be saved again until reviewed. Ask the Principal to re-review them.');
  } else {
    console.log('[migrate] All approved/published announcements have a recorded approval.');
  }

  await ApprovalLog.syncIndexes();
  await Notification.syncIndexes();
  await User.syncIndexes();
  console.log('[migrate] Indexes synced (approvallogs, notifications, users)');
  console.log('[migrate] Done.');
}

main()
  .catch((err) => {
    console.error('[migrate] Failed:', err.message);
    process.exitCode = 1;
  })
  .finally(() => mongoose.disconnect());
