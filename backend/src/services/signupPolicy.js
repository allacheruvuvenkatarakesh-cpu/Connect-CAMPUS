/**
 * Student self sign-up rules (pure; tests/signupPolicy.test.js).
 * Only addresses at the college's own email domain(s) may create an account, and every
 * self-created account is a STUDENT (read-only role). Staff, HOD, Principal, operator and admin
 * accounts are still created only by a Super Admin.
 */

/** "college.edu, Mail.College.edu " → ['college.edu', 'mail.college.edu'] (invalid entries dropped). */
export function parseDomains(raw = '') {
  return String(raw)
    .split(',')
    .map((d) => d.trim().toLowerCase().replace(/^@/, ''))
    .filter((d) => /^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(d));
}

/** True when the address is at an allowed domain (exact match only: no look-alike suffixes). */
export function emailDomainAllowed(email, domains) {
  const at = String(email || '').toLowerCase().trim().lastIndexOf('@');
  if (at < 1) return false;
  const domain = String(email).toLowerCase().trim().slice(at + 1);
  return domains.includes(domain);
}
