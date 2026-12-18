import { z } from 'zod';
import {
  CONNECTION_STATUS,
  CONNECTION_TYPES,
  CONTROLLER_BRANDS,
  CONTROLLER_PROTOCOLS,
  DELIVERY_STATE_VALUES,
  DISPLAY_STATUSES,
  GATEWAY_TYPES,
  HARDWARE_FIELD_SOURCES,
  HARDWARE_FIELD_STATUS,
  HARDWARE_TEXT_FIELDS,
  INTEGRATION_MODES,
  ORIENTATIONS,
  SCREEN_TYPES,
} from '../config/constants.js';
import { SLUG_REGEX } from '../services/displayPolicy.js';
import { sanitizeLine, sanitizeText } from '../utils/sanitize.js';

const objectId = z.string().regex(/^[a-f0-9]{24}$/i, 'Invalid id');
const line = (min, max, label) =>
  z.string().transform(sanitizeLine).pipe(z.string().min(min, `${label} must be at least ${min} characters`).max(max, `${label} is too long`));
const num = (min, max, label) =>
  z.coerce.number({ invalid_type_error: `${label} must be a number` }).min(min, `${label} must be at least ${min}`).max(max, `${label} must be at most ${max}`);
const int = (min, max, label) => num(min, max, label).int(`${label} must be a whole number`);

const dimensions = z
  .object({
    widthPx: int(8, 16384, 'Width'),
    heightPx: int(8, 16384, 'Height'),
    pixelPitchMm: num(0.5, 50, 'Pixel pitch').nullable().optional(),
    physicalWidthMm: int(1, 100000, 'Physical width').nullable().optional(),
    physicalHeightMm: int(1, 100000, 'Physical height').nullable().optional(),
  })
  .strict();

const controller = z
  .object({
    brand: z.enum(CONTROLLER_BRANDS),
    model: line(0, 100, 'Model').optional(),
    firmwareVersion: line(0, 50, 'Firmware').optional(),
    protocol: z.enum(CONTROLLER_PROTOCOLS).optional(),
    connectionType: z.enum(CONNECTION_TYPES).optional(),
    notes: z.string().transform(sanitizeText).pipe(z.string().max(1000)).optional(),
  })
  .strict();

const capabilities = z
  .object({
    text: z.boolean(),
    scrolling: z.boolean(),
    image: z.boolean(),
    video: z.boolean(),
    displayConfirmation: z.boolean(),
  })
  .partial()
  .strict();

const base = {
  name: line(2, 100, 'Name'),
  code: z.string().trim().toUpperCase().regex(/^[A-Z0-9_-]{2,30}$/, 'Screen ID: 2–30 letters, digits, "-" or "_"'),
  slug: z.string().trim().toLowerCase().regex(SLUG_REGEX, 'Display URL: lowercase letters, digits and hyphens'),
  campus: objectId,
  building: line(0, 100, 'Building'),
  location: line(0, 200, 'Location'),
  departments: z.array(objectId).max(50),
  screenType: z.enum(SCREEN_TYPES),
  orientation: z.enum(ORIENTATIONS),
  displayStatus: z.enum(DISPLAY_STATUSES),
  integrationMode: z.enum(INTEGRATION_MODES),
  dimensions,
  controller,
  gateway: objectId.nullable(),
  capabilities,
  notes: z.string().transform(sanitizeText).pipe(z.string().max(1000)),
};

export const createScreenSchema = z
  .object({
    ...Object.fromEntries(Object.entries(base).map(([k, v]) => [k, ['name', 'code', 'dimensions'].includes(k) ? v : v.optional()])),
  })
  .strict();

export const updateScreenSchema = z
  .object(Object.fromEntries(Object.entries(base).map(([k, v]) => [k, v.optional()])))
  .strict()
  .refine((v) => Object.keys(v).length > 0, { message: 'Nothing to update' });

export const listScreensQuery = z
  .object({
    page: int(1, 10000, 'page').optional(),
    limit: int(1, 100, 'limit').optional(),
    search: z.string().trim().max(50).optional(),
    status: z.enum(CONNECTION_STATUS).optional(),
    integrationMode: z.enum(INTEGRATION_MODES).optional(),
    screenType: z.enum(SCREEN_TYPES).optional(),
    displayStatus: z.enum(DISPLAY_STATUSES).optional(),
    campus: objectId.optional(),
    department: objectId.optional(),
    assignable: z.enum(['true', 'false']).optional(),
  })
  .strict();

export const publishSchema = z
  .object({
    announcementId: objectId,
    screenIds: z.array(objectId).min(1, 'Select at least one screen').max(50).transform((ids) => [...new Set(ids.map((i) => i.toLowerCase()))]),
  })
  .strict();

const stateList = z
  .string()
  .trim()
  .max(200)
  .transform((s) => s.split(',').map((x) => x.trim()).filter(Boolean))
  .pipe(z.array(z.enum(DELIVERY_STATE_VALUES)).max(6));

export const deliveriesQuery = z
  .object({
    page: int(1, 10000, 'page').optional().default(1),
    limit: int(1, 50, 'limit').optional().default(20),
    screen: objectId.optional(),
    announcement: objectId.optional(),
    state: stateList.optional(),
    simulated: z.enum(['true', 'false']).optional(),
    search: z.string().trim().max(100).optional(),
  })
  .strict();

export const brandingSchema = z
  .object({
    collegeName: line(0, 120, 'College name').optional(),
    logoMediaId: objectId.nullable().optional(),
  })
  .strict()
  .refine((v) => Object.keys(v).length > 0, { message: 'Nothing to update' });

export const gatewayCreateSchema = z
  .object({
    name: line(2, 100, 'Name'),
    location: line(0, 200, 'Location').optional(),
    type: z.enum(GATEWAY_TYPES.filter((t) => t !== 'simulated')).optional(),
    campus: objectId.optional(),
    supportedAdapters: z.array(z.string().trim().regex(/^[a-z0-9_-]{2,40}$/)).max(20).optional(),
  })
  .strict();

export const gatewayUpdateSchema = z
  .object({
    name: line(2, 100, 'Name').optional(),
    location: line(0, 200, 'Location').optional(),
    isActive: z.boolean().optional(),
    supportedAdapters: z.array(z.string().trim().regex(/^[a-z0-9_-]{2,40}$/)).max(20).optional(),
  })
  .strict()
  .refine((v) => Object.keys(v).length > 0, { message: 'Nothing to update' });

const agentText = (max) => z.string().max(max).transform((s) => s.replace(/[\u0000-\u001f\u007f]/g, ' ').trim());
export const heartbeatSchema = z
  .object({
    softwareVersion: z.string().max(40).optional(),
    screens: z
      .array(
        z
          .object({
            screenId: objectId,
            reachable: z.boolean().nullable(),
            adapter: z.string().regex(/^[a-z0-9_-]{1,40}$/).optional(),
            simulated: z.boolean().optional(),
            detail: agentText(200).optional(),
          })
          .strict(),
      )
      .max(200)
      .optional(),
    // Phase 9: gateway agent self-report (no secrets accepted)
    agent: z
      .object({
        agentVersion: agentText(40).optional(),
        platform: agentText(60).optional(),
        queueDepth: z.number().int().min(0).max(1_000_000).optional(),
        outboxDepth: z.number().int().min(0).max(1_000_000).optional(),
        adapters: z.array(z.object({ id: z.string().regex(/^[a-z0-9_-]{1,40}$/), label: agentText(100), simulated: z.boolean() }).strict()).max(20).optional(),
        lastError: agentText(300).optional(),
      })
      .strict()
      .optional(),
  })
  .strict();

// ---------------- Phase 9: hardware discovery & LED jobs ----------------
const hwField = z
  .object({
    value: z.string().max(300).transform((s) => s.replace(/[\u0000-\u001f\u007f<>]/g, ' ').trim()),
    status: z.enum(HARDWARE_FIELD_STATUS),
    source: z.enum(HARDWARE_FIELD_SOURCES).optional().default(''),
    note: z.string().max(300).transform((s) => s.replace(/[\u0000-\u001f\u007f<>]/g, ' ').trim()).optional().default(''),
  })
  .strict();

export const hardwareUpdateSchema = z
  .object({
    fields: z.object(Object.fromEntries(HARDWARE_TEXT_FIELDS.map((f) => [f, hwField.optional()]))).strict().optional(),
    checklist: z
      .object({
        controllerLabelRecorded: z.boolean().optional(),
        appScreensRecorded: z.boolean().optional(),
        vendorContacted: z.boolean().optional(),
        documentationReceived: z.boolean().optional(),
        networkAdminConsulted: z.boolean().optional(),
      })
      .strict()
      .optional(),
    notes: z.string().max(2000).transform((s) => s.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f<>]/g, ' ')).optional(),
  })
  .strict()
  .refine((v) => v.fields || v.checklist || v.notes !== undefined, { message: 'Nothing to update' });

export const gatewayTestSchema = z.object({ screenIds: z.array(objectId).max(50).optional() }).strict();

export const ledJobCreateSchema = z
  .object({
    announcementId: objectId,
    screenIds: z.array(objectId).min(1, 'Select at least one screen').max(50),
    requestId: z.string().regex(/^[A-Za-z0-9_-]{8,64}$/, 'requestId must be 8–64 letters, digits, _ or -').optional(),
  })
  .strict();

export const ledJobsQuery = z
  .object({
    page: z.coerce.number().int().min(1).max(10000).optional().default(1),
    limit: z.coerce.number().int().min(1).max(100).optional().default(25),
    state: z
      .string()
      .optional()
      .transform((v) => (v ? v.split(',').filter(Boolean) : undefined))
      .pipe(z.array(z.enum(DELIVERY_STATE_VALUES)).max(6).optional()),
    pending: z.enum(['true', 'false']).transform((v) => v === 'true').optional(),
    screen: objectId.optional(),
    gateway: objectId.optional(),
    simulated: z.enum(['true', 'false']).optional(),
    search: z.string().trim().max(100).optional(),
  })
  .strict();
