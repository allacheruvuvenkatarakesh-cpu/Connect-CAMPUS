import mongoose from 'mongoose';
import { ERP_ANNOUNCEABLE_TYPES, ERP_AUTH_TYPES, ERP_DATA_TYPES, ERP_MODES, ERP_SYNC_STATUS_VALUES } from '../config/constants.js';

const { Schema } = mongoose;

/**
 * ERP CONNECTION (Phase 8) — how CampusConnect reads one college ERP.
 *
 * mode "mock": built-in SAMPLE data (no network). It is always shown as MOCK and can never be
 *              reported as a verified live ERP.
 * mode "rest": a real REST/JSON ERP. `liveVerifiedAt` is set only after a successful connection
 *              test against that ERP.
 *
 * Credentials are never stored in plain text:
 *   - credentialEnv: the NAME of an environment variable (must start with ERP_CRED_), or
 *   - encryptedSecret: AES-256-GCM ciphertext made with ERP_ENCRYPTION_KEY (select: false).
 * Neither the secret nor the ciphertext is ever returned by the API or written to logs.
 */
const endpointSchema = new Schema(
  {
    type: { type: String, enum: ERP_DATA_TYPES, required: true },
    path: { type: String, trim: true, maxlength: 200, required: true },
    enabled: { type: Boolean, default: true },
    // Dot path to the array of items in the JSON response ('' = auto: root array, data, items, results, records)
    itemsPath: { type: String, trim: true, maxlength: 100, default: '' },
    // Our field name -> dot path in the ERP item, e.g. { subject: "course.name", date: "exam_date" }
    fieldMap: { type: Map, of: String, default: () => new Map() },
  },
  { _id: false },
);

const secretSchema = new Schema(
  {
    iv: { type: String, required: true },
    tag: { type: String, required: true },
    data: { type: String, required: true },
  },
  { _id: false },
);

const erpConnectionSchema = new Schema(
  {
    name: { type: String, required: true, trim: true, minlength: 3, maxlength: 80 },
    mode: { type: String, enum: ERP_MODES, required: true, default: 'mock' },
    vendor: { type: String, trim: true, maxlength: 80, default: '' }, // free text, e.g. the ERP product name
    baseUrl: { type: String, trim: true, maxlength: 300, default: '' },
    testPath: { type: String, trim: true, maxlength: 200, default: '' },
    auth: {
      type: { type: String, enum: ERP_AUTH_TYPES, default: 'none' },
      headerName: { type: String, trim: true, maxlength: 60, default: 'X-API-Key' },
      username: { type: String, trim: true, maxlength: 120, default: '' },
      credentialEnv: { type: String, trim: true, maxlength: 80, default: '' },
      encryptedSecret: { type: secretSchema, default: null, select: false },
      secretUpdatedAt: { type: Date, default: null },
    },
    endpoints: { type: [endpointSchema], default: [] },
    // 0 = manual only
    syncIntervalMinutes: { type: Number, min: 0, max: 10080, default: 0 },
    // Eligible new/changed records of these types become announcement DRAFTS automatically.
    autoDraftTypes: { type: [{ type: String, enum: ERP_ANNOUNCEABLE_TYPES }], default: [] },
    translateToTelugu: { type: Boolean, default: false },
    mockScenario: { type: String, enum: ['normal', 'auth_error', 'server_error'], default: 'normal' },
    isActive: { type: Boolean, default: true },
    archivedAt: { type: Date, default: null },

    // Health
    lastTest: {
      at: { type: Date, default: null },
      ok: { type: Boolean, default: null },
      code: { type: String, default: '' },
      message: { type: String, maxlength: 300, default: '' },
      latencyMs: { type: Number, default: null },
    },
    liveVerifiedAt: { type: Date, default: null },
    lastSyncAt: { type: Date, default: null },
    lastSyncStatus: { type: String, enum: [...ERP_SYNC_STATUS_VALUES, null], default: null },
    lastSuccessfulSyncAt: { type: Date, default: null },
    consecutiveFailures: { type: Number, default: 0 },
    // One sync at a time per connection (atomic lease; expires if a process dies)
    syncLock: {
      owner: { type: String, default: null },
      until: { type: Date, default: null },
    },

    createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    updatedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true },
);

erpConnectionSchema.index({ name: 1 }, { unique: true, partialFilterExpression: { archivedAt: null } });
erpConnectionSchema.index({ isActive: 1, syncIntervalMinutes: 1 });

export const ErpConnection = mongoose.models.ErpConnection || mongoose.model('ErpConnection', erpConnectionSchema);
