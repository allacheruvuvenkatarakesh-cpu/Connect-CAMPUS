import { z } from 'zod';
import { ANNOUNCEMENT_CATEGORIES, PUSH_TOPICS, UI_LANGUAGES } from '../config/constants.js';
import { sanitizeLine } from '../utils/sanitize.js';

/** Phase 10: mobile app and push notification request schemas (strict: unknown keys are refused). */

const objectId = z.string().regex(/^[a-f0-9]{24}$/i, 'Invalid id');
const int = (min, max, label) => z.coerce.number({ invalid_type_error: `${label} must be a number` }).int().min(min).max(max);
const flag = z.enum(['true', 'false']);
const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use HH:mm (24-hour)');

export const mobileFeedQuery = z
  .object({
    scope: z.enum(['for_me', 'all']).optional().default('for_me'),
    category: z.enum(ANNOUNCEMENT_CATEGORIES).optional(),
    department: objectId.optional(),
    search: z.string().transform(sanitizeLine).pipe(z.string().max(100, 'Search is too long')).optional(),
    saved: flag.optional(),
    unread: flag.optional(),
    page: int(1, 10000, 'page').optional().default(1),
    limit: int(1, 50, 'limit').optional().default(20),
  })
  .strict();

const stateFields = { read: z.boolean().optional(), saved: z.boolean().optional() };
const atLeastOne = (v) => v.read !== undefined || v.saved !== undefined;

export const announcementStateSchema = z.object(stateFields).strict().refine(atLeastOne, { message: 'Send read and/or saved' });

/** Offline changes replayed when the phone is back online. */
export const announcementStateSyncSchema = z
  .object({
    changes: z
      .array(z.object({ id: objectId, ...stateFields, at: z.string().max(40).optional() }).strict().refine(atLeastOne, { message: 'Send read and/or saved' }))
      .min(1)
      .max(100),
  })
  .strict();

const b64url = (max) => z.string().max(max).regex(/^[A-Za-z0-9_-]+=*$/, 'Must be base64url');

export const registerDeviceSchema = z
  .object({
    subscription: z
      .object({
        endpoint: z.string().max(1024),
        expirationTime: z.number().nullable().optional(),
        keys: z.object({ p256dh: b64url(200), auth: b64url(100) }).strict(),
      })
      .strict(),
    label: z.string().transform(sanitizeLine).pipe(z.string().max(80)).optional(),
    platform: z.enum(['android', 'ios', 'desktop', 'other']).optional(),
    language: z.enum(UI_LANGUAGES).optional(),
    previousEndpoint: z.string().max(1024).optional(), // from pushsubscriptionchange: retire the old one
  })
  .strict();

export const unregisterDeviceSchema = z
  .object({ endpoint: z.string().max(1024).optional(), deviceId: objectId.optional() })
  .strict()
  .refine((v) => Boolean(v.endpoint) !== Boolean(v.deviceId), { message: 'Send either endpoint or deviceId' });

export const devicesQuery = z.object({ endpoint: z.string().max(1024).optional() }).strict();

export const preferencesSchema = z
  .object({
    pushEnabled: z.boolean().optional(),
    topics: z.object(Object.fromEntries(PUSH_TOPICS.map((t) => [t, z.boolean().optional()]))).strict().optional(),
    quietHours: z.object({ enabled: z.boolean().optional(), start: hhmm.optional(), end: hhmm.optional() }).strict().optional(),
    language: z.enum(UI_LANGUAGES).optional(),
  })
  .strict()
  .refine((v) => Object.keys(v).length > 0, { message: 'Nothing to update' });
