import { z } from 'zod';
import { ERP_ANNOUNCEABLE_TYPES, ERP_AUTH_TYPES, ERP_DATA_TYPES, ERP_MODES, ERP_RECORD_STATUS_VALUES, ERP_SYNC_STATUS_VALUES } from '../config/constants.js';
import { CRED_ENV_RE } from '../services/erp/erpPolicy.js';
import { sanitizeLine } from '../utils/sanitize.js';

/** Phase 8 request schemas. All strict: unknown fields are rejected. */
const objectId = z.string().regex(/^[a-f0-9]{24}$/i, 'Invalid id');
const line = (max) => z.string().transform(sanitizeLine).pipe(z.string().max(max));
const dataPath = z.string().trim().max(100).regex(/^[A-Za-z0-9_.]*$/, 'Use letters, digits, _ and dots only');

const endpoint = z
  .object({
    type: z.enum(ERP_DATA_TYPES),
    path: z.string().trim().min(1).max(200),
    enabled: z.boolean().optional().default(true),
    itemsPath: dataPath.optional().default(''),
    fieldMap: z.record(z.string().regex(/^[A-Za-z]{1,40}$/), dataPath).optional().default({}),
  })
  .strict();

const auth = z
  .object({
    type: z.enum(ERP_AUTH_TYPES).optional(),
    headerName: z.string().trim().regex(/^[A-Za-z0-9-]{1,60}$/, 'Header names use letters, digits and -').optional(),
    username: line(120).optional(),
    credentialEnv: z.union([z.literal(''), z.string().trim().regex(CRED_ENV_RE, 'Must be the NAME of a variable starting with ERP_CRED_')]).optional(),
    // Write-only: encrypted on save, never returned.
    secret: z.string().min(1).max(2000).optional(),
    clearSecret: z.boolean().optional(),
  })
  .strict();

const connectionFields = {
  name: line(80).pipe(z.string().min(3, 'Name must be at least 3 characters')),
  mode: z.enum(ERP_MODES),
  vendor: line(80).optional(),
  baseUrl: z.string().trim().max(300).optional(),
  testPath: z.union([z.literal(''), z.string().trim().max(200)]).optional(),
  auth: auth.optional(),
  endpoints: z.array(endpoint).max(ERP_DATA_TYPES.length).optional(),
  syncIntervalMinutes: z.number().int().min(0).max(10080).optional(),
  autoDraftTypes: z.array(z.enum(ERP_ANNOUNCEABLE_TYPES)).max(ERP_ANNOUNCEABLE_TYPES.length).transform((a) => [...new Set(a)]).optional(),
  translateToTelugu: z.boolean().optional(),
  mockScenario: z.enum(['normal', 'auth_error', 'server_error']).optional(),
  isActive: z.boolean().optional(),
};

export const createConnectionSchema = z.object(connectionFields).strict();
export const updateConnectionSchema = z
  .object(Object.fromEntries(Object.entries(connectionFields).map(([k, v]) => [k, v.optional()])))
  .strict();

export const testConnectionSchema = z
  .object({
    connectionId: objectId.optional(),
    config: z
      .object({ mode: z.enum(ERP_MODES).optional(), baseUrl: z.string().trim().max(300).optional(), testPath: connectionFields.testPath, auth: auth.optional(), endpoints: z.array(endpoint).max(ERP_DATA_TYPES.length).optional(), mockScenario: connectionFields.mockScenario })
      .strict()
      .optional(),
  })
  .strict()
  .refine((v) => Boolean(v.connectionId) !== Boolean(v.config), { message: 'Send either connectionId or config' });

export const syncSchema = z
  .object({ connectionId: objectId, types: z.array(z.enum(ERP_DATA_TYPES)).min(1).max(ERP_DATA_TYPES.length).optional() })
  .strict();

const page = z.coerce.number().int().min(1).max(10000).optional().default(1);
const limit = z.coerce.number().int().min(1).max(100).optional().default(25);

export const historyQuerySchema = z.object({ connection: objectId.optional(), status: z.enum(ERP_SYNC_STATUS_VALUES).optional(), page, limit }).strict();

export const recordsQuerySchema = z
  .object({
    connection: objectId.optional(),
    type: z.enum(ERP_DATA_TYPES).optional(),
    status: z.enum([...ERP_RECORD_STATUS_VALUES]).optional(),
    q: z.string().trim().max(100).optional(),
    changed: z.enum(['true', 'false']).transform((v) => v === 'true').optional(),
    page,
    limit,
  })
  .strict();

const wall = z.string().trim().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/, 'Use YYYY-MM-DDTHH:mm (college time)');
export const createDraftSchema = z
  .object({
    translate: z.boolean().optional().default(false),
    targetScreens: z.array(objectId).max(50).optional(),
    startAt: wall.optional(),
    endAt: wall.optional(),
    audience: z.enum(['all', 'students', 'staff']).optional(),
  })
  .strict();

export const ignoreSchema = z.object({ ignored: z.boolean() }).strict();
