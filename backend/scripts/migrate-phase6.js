/**
 * Phase 6 database migration (idempotent — safe to run more than once).
 *   1. displaycontents: source/sourceKey = "manual" for existing items; the Phase 5 unique index
 *      { announcement, screen } is replaced by { announcement, screen, sourceKey } so a manual
 *      publish, a schedule and an emergency can coexist on one screen.
 *   2. schedules (Phase 1 collection): status, revision, conflictPolicy, recurrence defaults.
 *   3. Builds indexes for jobs, schedules, scheduleruns, emergencyalerts, displaycontents,
 *      publishinglogs.
 * Usage:  npm run migrate:phase6
 */
import mongoose from 'mongoose';
import { env } from '../src/config/env.js';
import { DisplayContent, EmergencyAlert, Job, PublishingLog, Schedule, ScheduleRun } from '../src/models/index.js';

async function main() {
  console.log(`[migrate] Connecting to ${env.mongodbUri.replace(/\/\/[^@]*@/, '//***@')}`);
  await mongoose.connect(env.mongodbUri, { serverSelectionTimeoutMS: 8000 });
  const db = mongoose.connection;

  const dc = db.collection('displaycontents');
  const r1 = await dc.updateMany({ sourceKey: { $exists: false } }, { $set: { source: 'manual', sourceKey: 'manual' } });
  console.log(`[migrate] display content source defaults: ${r1.modifiedCount}`);
  const indexes = await dc.indexes().catch(() => []);
  if (indexes.some((i) => i.name === 'announcement_1_screen_1')) {
    await dc.dropIndex('announcement_1_screen_1');
    console.log('[migrate] dropped Phase 5 index displaycontents.announcement_1_screen_1');
  }

  const sc = db.collection('schedules');
  const r2 = await sc.updateMany({ status: { $exists: false }, isActive: true }, { $set: { status: 'scheduled' } });
  const r3 = await sc.updateMany({ status: { $exists: false } }, { $set: { status: 'cancelled', cancelReason: 'Inactive before Phase 6' } });
  await sc.updateMany({ revision: { $exists: false } }, { $set: { revision: 1 } });
  await sc.updateMany({ conflictPolicy: { $exists: false } }, { $set: { conflictPolicy: 'exclusive' } });
  await sc.updateMany({ 'recurrence.interval': { $exists: false } }, { $set: { 'recurrence.interval': 1, 'recurrence.unit': 'day', 'recurrence.exceptDates': [] } });
  await sc.updateMany({ changes: { $exists: false } }, { $set: { changes: [] } });
  console.log(`[migrate] schedules: ${r2.modifiedCount} set to scheduled, ${r3.modifiedCount} inactive set to cancelled`);

  for (const m of [Job, Schedule, ScheduleRun, EmergencyAlert, DisplayContent, PublishingLog]) await m.syncIndexes();
  console.log('[migrate] Indexes synced (jobs, schedules, scheduleruns, emergencyalerts, displaycontents, publishinglogs)');
  console.log('[migrate] Done. Existing schedules are planned automatically when the API starts.');
}

main()
  .catch((err) => {
    console.error('[migrate] Failed:', err.message);
    process.exitCode = 1;
  })
  .finally(() => mongoose.disconnect());
