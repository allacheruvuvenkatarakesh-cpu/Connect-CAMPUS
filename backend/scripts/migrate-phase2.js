/**
 * Phase 2 database migration (idempotent — safe to run more than once).
 *   1. Renames role "faculty" → "staff" on existing users.
 *   2. Adds mustChangePassword / tokenVersion / failedLoginAttempts defaults to old user documents.
 *   3. Builds indexes for users and the new refreshtokens collection (incl. TTL index).
 * Usage:  npm run migrate:phase2
 */
import mongoose from 'mongoose';
import { env } from '../src/config/env.js';
import { RefreshToken, User } from '../src/models/index.js';

async function main() {
  console.log(`[migrate] Connecting to ${env.mongodbUri.replace(/\/\/[^@]*@/, '//***@')}`);
  await mongoose.connect(env.mongodbUri, { serverSelectionTimeoutMS: 8000 });
  const users = mongoose.connection.collection('users'); // raw collection: bypasses the new role enum

  const renamed = await users.updateMany({ role: 'faculty' }, { $set: { role: 'staff' } });
  console.log(`[migrate] Roles faculty → staff: ${renamed.modifiedCount}`);

  const defaults = [
    ['mustChangePassword', false],
    ['tokenVersion', 0],
    ['failedLoginAttempts', 0],
    ['lockUntil', null],
  ];
  for (const [field, value] of defaults) {
    const r = await users.updateMany({ [field]: { $exists: false } }, { $set: { [field]: value } });
    console.log(`[migrate] Default ${field}: ${r.modifiedCount}`);
  }

  await User.syncIndexes();
  await RefreshToken.syncIndexes();
  console.log('[migrate] Indexes synced for users and refreshtokens');
  console.log('[migrate] Done.');
}

main()
  .catch((err) => {
    console.error('[migrate] Failed:', err.message);
    process.exitCode = 1;
  })
  .finally(() => mongoose.disconnect());
