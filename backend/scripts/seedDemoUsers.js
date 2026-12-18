/**
 * Creates one DEMO account per role so you can test role-based access locally:
 *   principal@college.local, staff@college.local, operator@college.local,
 *   viewer@college.local, disabled@college.local (isActive=false),
 *   approver.admin@college.local (Super Admin authorised to approve — Phase 4),
 *   student@college.local, student.ece@college.local, hod@college.local (Phase 10 mobile roles)
 * All use SEED_DEMO_PASSWORD from .env. Refuses to run when NODE_ENV=production.
 * Run `npm run seed` first (it creates the campus and departments).
 * Usage:  npm run seed:demo-users
 */
import mongoose from 'mongoose';
import { env } from '../src/config/env.js';
import { ROLES } from '../src/config/constants.js';
import { AuditLog, Campus, Department, User } from '../src/models/index.js';
import { checkPassword } from '../src/utils/passwordPolicy.js';

const DEMO_USERS = [
  { email: 'principal@college.local', name: 'Demo Principal', role: ROLES.PRINCIPAL, dept: 'ADMIN' },
  { email: 'staff@college.local', name: 'Demo Staff Member', role: ROLES.STAFF, dept: 'CSE' },
  { email: 'operator@college.local', name: 'Demo LED Operator', role: ROLES.LED_OPERATOR, dept: 'ADMIN' },
  { email: 'viewer@college.local', name: 'Demo Viewer', role: ROLES.VIEWER, dept: 'ECE' },
  { email: 'disabled@college.local', name: 'Demo Disabled User', role: ROLES.STAFF, dept: 'CSE', isActive: false },
  // Phase 4: a Super Admin explicitly authorised to approve (the main seeded admin is NOT).
  { email: 'approver.admin@college.local', name: 'Demo Approver Admin', role: ROLES.SUPER_ADMIN, dept: 'ADMIN', canApprove: true },
  // Phase 10: mobile roles
  { email: 'student@college.local', name: 'Demo Student (CSE)', role: ROLES.STUDENT, dept: 'CSE' },
  { email: 'student.ece@college.local', name: 'Demo Student (ECE)', role: ROLES.STUDENT, dept: 'ECE' },
  { email: 'hod@college.local', name: 'Demo HOD (CSE)', role: ROLES.HOD, dept: 'CSE' },
];

async function main() {
  if (env.isProduction) throw new Error('Demo users must never be created in production');
  const password = process.env.SEED_DEMO_PASSWORD || '';
  const problems = checkPassword(password);
  if (problems.length) throw new Error(`SEED_DEMO_PASSWORD is not acceptable: ${problems.join('; ')}`);

  await mongoose.connect(env.mongodbUri, { serverSelectionTimeoutMS: 8000 });
  const campus = await Campus.findOne({ code: 'MAIN' });
  if (!campus) throw new Error('Run `npm run seed` first (campus MAIN not found)');
  const depts = Object.fromEntries((await Department.find({ campus: campus._id })).map((d) => [d.code, d._id]));
  const passwordHash = await User.hashPassword(password);

  for (const u of DEMO_USERS) {
    const existing = await User.findOne({ email: u.email });
    if (existing) {
      console.log(`[demo-users] exists   ${u.email.padEnd(26)} ${u.role}`);
      continue;
    }
    await User.create({
      name: u.name,
      email: u.email,
      role: u.role,
      passwordHash,
      campus: campus._id,
      department: depts[u.dept] || null,
      isActive: u.isActive !== false,
      mustChangePassword: false,
      canApproveAnnouncements: u.canApprove === true,
    });
    console.log(`[demo-users] created  ${u.email.padEnd(26)} ${u.role}${u.isActive === false ? ' (disabled)' : ''}`);
  }

  await AuditLog.create({ action: 'system.seed_demo_users', entityType: 'System', message: 'Demo role accounts seeded' });
  console.log('[demo-users] Done. These are DEMO accounts — delete them before going live.');
}

main()
  .catch((err) => {
    console.error('[demo-users] Failed:', err.message);
    process.exitCode = 1;
  })
  .finally(() => mongoose.disconnect());
