/**
 * Password policy shared by user creation, password change and admin reset.
 * Dependency-free so it can be unit tested in isolation.
 */
export const PASSWORD_MIN_LENGTH = 10;
// bcrypt only uses the first 72 BYTES of a password; reject longer ones instead of silently truncating.
export const PASSWORD_MAX_BYTES = 72;

const COMMON = new Set([
  'password123',
  'password1234',
  'passw0rd123',
  'qwerty12345',
  'qwertyuiop1',
  '1234567890a',
  'abc1234567',
  'welcome123',
  'welcome1234',
  'admin12345',
  'admin123456',
  'iloveyou123',
  'letmein1234',
  'college123',
  'college1234',
  'principal123',
]);

/** Returns a list of human-readable problems; an empty list means the password is acceptable. */
export function checkPassword(password, { email = '', name = '' } = {}) {
  const problems = [];
  if (typeof password !== 'string' || password.length === 0) return ['Password is required'];

  if (password.length < PASSWORD_MIN_LENGTH) problems.push(`Use at least ${PASSWORD_MIN_LENGTH} characters`);
  if (Buffer.byteLength(password, 'utf8') > PASSWORD_MAX_BYTES) problems.push(`Use at most ${PASSWORD_MAX_BYTES} bytes`);
  if (!/[A-Za-z]/.test(password)) problems.push('Include at least one letter');
  if (!/\d/.test(password)) problems.push('Include at least one number');
  if (/^\s|\s$/.test(password)) problems.push('Do not start or end with a space');

  const lower = password.toLowerCase();
  if (COMMON.has(lower)) problems.push('This password is too common');

  const local = String(email).split('@')[0].toLowerCase();
  if (local.length >= 4 && lower.includes(local)) problems.push('Do not include your email name in the password');

  const firstName = String(name).trim().split(/\s+/)[0]?.toLowerCase() || '';
  if (firstName.length >= 4 && lower.includes(firstName)) problems.push('Do not include your name in the password');

  return problems;
}
