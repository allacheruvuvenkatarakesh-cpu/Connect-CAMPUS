/**
 * Phase 5 database migration (idempotent — safe to run more than once).
 *   1. screens: slug (from code; demo screens → main-gate / cse / auditorium), screenType,
 *      orientation, displayStatus, controller.connectionType, dimensions.pixelPitchMm.
 *   2. publishinglogs: delivery state "sent_to_gateway" → "gateway_received".
 *   3. announcements: template + new display settings defaults.
 *   4. media: purpose default.
 *   5. Builds indexes (screens.slug unique, displaycontents, publishinglogs).
 * Usage:  npm run migrate:phase5
 */
import mongoose from 'mongoose';
import { env } from '../src/config/env.js';
import { DisplayContent, Gateway, Media, PublishingLog, Screen } from '../src/models/index.js';
import { slugify } from '../src/services/displayPolicy.js';

const KNOWN = {
  'MAIN-GATE': { slug: 'main-gate', screenType: 'outdoor_led', pixelPitchMm: 10 },
  'CSE-DEPT': { slug: 'cse', screenType: 'scrolling_board', pixelPitchMm: 5 },
  AUDITORIUM: { slug: 'auditorium', screenType: 'digital_notice', pixelPitchMm: 2.5 },
};

async function main() {
  console.log(`[migrate] Connecting to ${env.mongodbUri.replace(/\/\/[^@]*@/, '//***@')}`);
  await mongoose.connect(env.mongodbUri, { serverSelectionTimeoutMS: 8000 });
  const db = mongoose.connection;
  const screens = db.collection('screens');

  const used = new Set((await screens.find({ slug: { $exists: true, $ne: null } }).project({ slug: 1 }).toArray()).map((s) => s.slug));
  const missing = await screens.find({ $or: [{ slug: { $exists: false } }, { slug: null }] }).toArray();
  for (const s of missing) {
    const known = KNOWN[s.code] || {};
    let slug = known.slug || slugify(s.code) || `screen-${String(s._id).slice(-6)}`;
    let i = 2;
    while (used.has(slug)) slug = `${known.slug || slugify(s.code)}-${i++}`;
    used.add(slug);
    await screens.updateOne(
      { _id: s._id },
      {
        $set: {
          slug,
          screenType: s.screenType || known.screenType || 'indoor_led',
          orientation: s.orientation || ((s.dimensions?.heightPx || 0) > (s.dimensions?.widthPx || 0) ? 'portrait' : 'landscape'),
          displayStatus: s.displayStatus || 'active',
          'controller.connectionType': s.controller?.connectionType || (s.integrationMode === 'hardware' ? 'other' : 'simulated'),
          'dimensions.pixelPitchMm': s.dimensions?.pixelPitchMm ?? known.pixelPitchMm ?? null,
          lastDisconnectAt: s.lastDisconnectAt ?? null,
          lastContentUpdateAt: s.lastContentUpdateAt ?? null,
          notes: s.notes ?? '',
        },
      },
    );
    console.log(`[migrate] screen ${s.code} → /display/${slug}`);
  }

  const r1 = await db.collection('publishinglogs').updateMany({ state: 'sent_to_gateway' }, { $set: { state: 'gateway_received' } });
  const r2 = await db.collection('publishinglogs').updateMany(
    { 'stateHistory.state': 'sent_to_gateway' },
    { $set: { 'stateHistory.$[e].state': 'gateway_received' } },
    { arrayFilters: [{ 'e.state': 'sent_to_gateway' }] },
  );
  console.log(`[migrate] delivery state sent_to_gateway → gateway_received: ${r1.modifiedCount} (+${r2.modifiedCount} histories)`);

  const anns = db.collection('announcements');
  const r3 = await anns.updateMany({ template: { $exists: false } }, { $set: { template: 'none' } });
  for (const [field, value] of [['fontFamily', 'led_mono'], ['transition', 'fade'], ['showLogo', false], ['logoPosition', 'left'], ['mediaFit', 'contain']]) {
    await anns.updateMany({ [`displaySettings.${field}`]: { $exists: false } }, { $set: { [`displaySettings.${field}`]: value } });
  }
  console.log(`[migrate] announcements template default: ${r3.modifiedCount}`);

  const r4 = await db.collection('media').updateMany({ purpose: { $exists: false } }, { $set: { purpose: 'announcement' } });
  console.log(`[migrate] media purpose default: ${r4.modifiedCount}`);

  for (const m of [Screen, DisplayContent, PublishingLog, Gateway, Media]) await m.syncIndexes();
  console.log('[migrate] Indexes synced (screens, displaycontents, publishinglogs, gateways, media)');
  console.log('[migrate] Done.');
}

main()
  .catch((err) => {
    console.error('[migrate] Failed:', err.message);
    process.exitCode = 1;
  })
  .finally(() => mongoose.disconnect());
