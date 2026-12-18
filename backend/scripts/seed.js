/**
 * Seeds DEMO data for local development:
 *   - 1 campus, 3 departments
 *   - 1 SIMULATED gateway
 *   - 3 DEMO screens (Main Gate, CSE Department, Auditorium) — simulator only, NOT real hardware
 *   - 1 Super Admin account from SEED_SUPERADMIN_* environment variables (no hardcoded password)
 *
 * Safe to run repeatedly (upserts by code/email).
 * Usage:  npm run seed
 */
import mongoose from 'mongoose';
import { assertValidEnv, env } from '../src/config/env.js';
import { ROLES } from '../src/config/constants.js';
import { AuditLog, Campus, Department, Gateway, Screen, User } from '../src/models/index.js';
import { checkPassword } from '../src/utils/passwordPolicy.js';

async function upsert(Model, filter, values) {
  return Model.findOneAndUpdate(filter, { $set: values }, { upsert: true, new: true, runValidators: true, setDefaultsOnInsert: true });
}

async function main() {
  assertValidEnv();
  console.log(`[seed] Connecting to ${env.mongodbUri.replace(/\/\/[^@]*@/, '//***@')}`);
  await mongoose.connect(env.mongodbUri, { serverSelectionTimeoutMS: 8000 });
  await Promise.all([Campus, Department, Gateway, Screen, User, AuditLog].map((m) => m.syncIndexes()));

  const campus = await upsert(Campus, { code: 'MAIN' }, {
    name: 'Main Campus',
    displayName: process.env.SEED_COLLEGE_NAME || 'Main Campus',
    address: 'Demo address — update in Settings',
    timezone: env.collegeTimezone,
  });

  const [cse, ece, admin] = await Promise.all([
    upsert(Department, { campus: campus._id, code: 'CSE' }, { name: 'Computer Science & Engineering' }),
    upsert(Department, { campus: campus._id, code: 'ECE' }, { name: 'Electronics & Communication Engineering' }),
    upsert(Department, { campus: campus._id, code: 'ADMIN' }, { name: 'Administration' }),
  ]);

  const gateway = await upsert(Gateway, { name: 'Demo Simulated Gateway', campus: campus._id }, {
    location: 'Virtual — runs in the browser simulator',
    type: 'simulated',
    isSimulated: true,
    supportedAdapters: ['simulated'],
  });

  const demoScreen = (code, name, building, location, departments, dims, extra) => ({
    filter: { code },
    values: {
      name,
      ...extra,
      campus: campus._id,
      building,
      location,
      departments,
      dimensions: dims,
      controller: { brand: 'simulated', model: 'Browser simulator', protocol: 'simulated', connectionType: 'simulated', notes: 'DEMO RECORD — not a physical device' },
      displayStatus: 'active',
      gateway: gateway._id,
      integrationMode: 'simulated',
      isDemo: true,
      capabilities: { text: true, scrolling: true, image: true, video: true, displayConfirmation: false },
    },
  });

  const screens = [
    demoScreen('MAIN-GATE', 'Main Gate LED', 'Main Gate', 'Entrance arch, facing road', [admin._id], { widthPx: 384, heightPx: 96, pixelPitchMm: 10 }, { slug: 'main-gate', screenType: 'outdoor_led', orientation: 'landscape' }),
    demoScreen('CSE-DEPT', 'CSE Department LED', 'CSE Block', 'Ground floor lobby', [cse._id], { widthPx: 256, heightPx: 128, pixelPitchMm: 5 }, { slug: 'cse', screenType: 'scrolling_board', orientation: 'landscape' }),
    demoScreen('AUDITORIUM', 'Auditorium LED', 'Auditorium', 'Stage right wall', [admin._id, cse._id, ece._id], { widthPx: 1920, heightPx: 1080, pixelPitchMm: 2.5 }, { slug: 'auditorium', screenType: 'digital_notice', orientation: 'landscape' }),
  ];
  for (const s of screens) await upsert(Screen, s.filter, s.values);

  // Super Admin from env only.
  const email = process.env.SEED_SUPERADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.SEED_SUPERADMIN_PASSWORD || '';
  let adminUser = null;
  const problems = checkPassword(password, { email });
  if (!email || problems.length) {
    console.warn(`[seed] Skipping Super Admin: set SEED_SUPERADMIN_EMAIL and a valid SEED_SUPERADMIN_PASSWORD in .env (${problems.join('; ') || 'email missing'})`);
  } else {
    const existing = await User.findOne({ email });
    if (existing) {
      console.log(`[seed] Super Admin ${email} already exists — password NOT changed`);
      adminUser = existing;
    } else {
      adminUser = await User.create({
        name: process.env.SEED_SUPERADMIN_NAME || 'System Administrator',
        email,
        passwordHash: await User.hashPassword(password),
        role: ROLES.SUPER_ADMIN,
        campus: campus._id,
        department: admin._id,
      });
      console.log(`[seed] Created Super Admin ${email}`);
    }
  }

  await AuditLog.create({
    actor: null,
    actorRole: 'system',
    action: 'system.seed',
    entityType: 'System',
    message: 'Demo data seeded: 1 campus, 3 departments, 1 simulated gateway, 3 demo screens',
    metadata: { superAdminCreated: Boolean(adminUser) },
  });

  console.log('[seed] Done. Demo screens are SIMULATED — no physical LED is connected.');
}

main()
  .catch((err) => {
    console.error('[seed] Failed:', err.message);
    process.exitCode = 1;
  })
  .finally(() => mongoose.disconnect());
