import crypto from 'node:crypto';

/**
 * AES-256-GCM encryption for secrets stored in MongoDB (Phase 8: ERP credentials).
 * The key comes from ERP_ENCRYPTION_KEY: 32 bytes written as 64 hex characters or base64.
 * Ciphertext is authenticated, so a tampered value fails to decrypt instead of yielding garbage.
 */

export function parseKey(raw) {
  if (!raw) return null;
  const value = String(raw).trim();
  let key = null;
  if (/^[0-9a-fA-F]{64}$/.test(value)) key = Buffer.from(value, 'hex');
  else {
    try {
      key = Buffer.from(value, 'base64');
    } catch {
      key = null;
    }
  }
  return key && key.length === 32 ? key : null;
}

export function encryptSecret(plain, rawKey) {
  const key = parseKey(rawKey);
  if (!key) throw new Error('ERP_ENCRYPTION_KEY is missing or not 32 bytes');
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const data = Buffer.concat([cipher.update(String(plain), 'utf8'), cipher.final()]);
  return { iv: iv.toString('base64'), tag: cipher.getAuthTag().toString('base64'), data: data.toString('base64') };
}

export function decryptSecret(box, rawKey) {
  const key = parseKey(rawKey);
  if (!key) throw new Error('ERP_ENCRYPTION_KEY is missing or not 32 bytes');
  if (!box?.iv || !box?.tag || !box?.data) throw new Error('No stored secret');
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(box.iv, 'base64'));
  decipher.setAuthTag(Buffer.from(box.tag, 'base64'));
  return Buffer.concat([decipher.update(Buffer.from(box.data, 'base64')), decipher.final()]).toString('utf8');
}
