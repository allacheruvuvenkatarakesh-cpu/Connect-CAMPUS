#!/usr/bin/env node
/**
 * Phase 10: generate the keys push notifications need. Run once per deployment:
 *   npm run push:keys
 * Copy the printed lines into backend/.env. Keep VAPID_PRIVATE_KEY and PUSH_ENCRYPTION_KEY secret
 * (never commit them, never put them in frontend code). Changing the VAPID keys later means every
 * phone has to register again; changing PUSH_ENCRYPTION_KEY makes stored subscriptions unreadable.
 */
import crypto from 'node:crypto';
import webpush from 'web-push';

const { publicKey, privateKey } = webpush.generateVAPIDKeys();
console.log('# Phase 10 push notifications — paste into backend/.env');
console.log('PUSH_PROVIDER=webpush');
console.log(`VAPID_PUBLIC_KEY=${publicKey}`);
console.log(`VAPID_PRIVATE_KEY=${privateKey}`);
console.log('VAPID_SUBJECT=mailto:it-admin@your-college.example   # change to a real contact address');
console.log(`PUSH_ENCRYPTION_KEY=${crypto.randomBytes(32).toString('hex')}`);
