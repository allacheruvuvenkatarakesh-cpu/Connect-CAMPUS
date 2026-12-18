import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { User } from '../../src/models/index.js';
import { signAccessToken } from '../../src/services/tokenService.js';

export const TEST_PASSWORD = 'Campus-Test-2026';

let mongo;

export async function startDb() {
  mongo = await MongoMemoryServer.create();
  await mongoose.connect(mongo.getUri());
  await Promise.all(Object.values(mongoose.models).map((m) => m.syncIndexes()));
}

export async function stopDb() {
  await mongoose.disconnect();
  await mongo?.stop();
}

let counter = 0;
/** Create a user with a real bcrypt hash of TEST_PASSWORD (or `password`). */
export async function createUser({ role = 'staff', password = TEST_PASSWORD, ...rest } = {}) {
  counter += 1;
  return User.create({
    name: rest.name || `Test ${role} ${counter}`,
    email: rest.email || `${role}.${counter}@test.local`,
    passwordHash: await User.hashPassword(password),
    role,
    ...rest,
  });
}

/** Authorization header with a freshly signed access token for the user. */
export function bearer(user) {
  return { Authorization: `Bearer ${signAccessToken(user)}` };
}

/** Extract "name=value" of the refresh cookie from a supertest response. */
export function refreshCookieFrom(res) {
  const cookies = res.headers['set-cookie'] || [];
  const c = cookies.find((x) => x.startsWith('scl_refresh='));
  return c ? c.split(';')[0] : null;
}

export const CSRF = { 'X-Requested-With': 'XMLHttpRequest' };
