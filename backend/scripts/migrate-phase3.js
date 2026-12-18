/**
 * Phase 3 database migration (idempotent — safe to run more than once).
 *   1. Announcement status "pending_approval" → "pending"; "archived" → "expired".
 *   2. Renames announcements.expiresAt → endAt (where endAt is not already set).
 *   3. Adds startAt / timezone / lastEditedBy / expiredAt defaults.
 *   4. Approval logs: fromStatus/toStatus "pending_approval" → "pending".
 *   5. Builds the new announcement indexes.
 * Usage:  npm run migrate:phase3
 */
import mongoose from 'mongoose';
import { env } from '../src/config/env.js';
import { Announcement } from '../src/models/index.js';

async function main() {
  console.log(`[migrate] Connecting to ${env.mongodbUri.replace(/\/\/[^@]*@/, '//***@')}`);
  await mongoose.connect(env.mongodbUri, { serverSelectionTimeoutMS: 8000 });
  const anns = mongoose.connection.collection('announcements'); // raw: bypasses the new enum
  const logs = mongoose.connection.collection('approvallogs');

  const r1 = await anns.updateMany({ status: 'pending_approval' }, { $set: { status: 'pending' } });
  const r2 = await anns.updateMany({ status: 'archived' }, { $set: { status: 'expired' } });
  console.log(`[migrate] Status pending_approval → pending: ${r1.modifiedCount}; archived → expired: ${r2.modifiedCount}`);

  const r3 = await anns.updateMany({ expiresAt: { $exists: true }, endAt: { $exists: false } }, { $rename: { expiresAt: 'endAt' } });
  const r4 = await anns.updateMany({ expiresAt: { $exists: true } }, { $unset: { expiresAt: '' } });
  console.log(`[migrate] expiresAt → endAt: ${r3.modifiedCount} (leftover removed: ${r4.modifiedCount})`);

  for (const [field, value] of [['startAt', null], ['endAt', null], ['timezone', env.collegeTimezone], ['lastEditedBy', null], ['expiredAt', null]]) {
    const r = await anns.updateMany({ [field]: { $exists: false } }, { $set: { [field]: value } });
    console.log(`[migrate] Default ${field}: ${r.modifiedCount}`);
  }

  for (const f of ['fromStatus', 'toStatus']) {
    const r = await logs.updateMany({ [f]: 'pending_approval' }, { $set: { [f]: 'pending' } });
    console.log(`[migrate] approvallogs.${f} renamed: ${r.modifiedCount}`);
  }

  await Announcement.syncIndexes();
  console.log('[migrate] Announcement indexes synced');
  console.log('[migrate] Done.');
}

main()
  .catch((err) => {
    console.error('[migrate] Failed:', err.message);
    process.exitCode = 1;
  })
  .finally(() => mongoose.disconnect());
