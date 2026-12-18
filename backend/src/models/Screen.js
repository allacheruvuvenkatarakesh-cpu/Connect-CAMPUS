import mongoose from 'mongoose';
import {
  CONNECTION_STATUS,
  CONNECTION_TYPES,
  CONTROLLER_BRANDS,
  CONTROLLER_PROTOCOLS,
  DISPLAY_STATUSES,
  HARDWARE_FIELD_SOURCES,
  HARDWARE_FIELD_STATUS,
  HARDWARE_TEXT_FIELDS,
  INTEGRATION_MODES,
  ORIENTATIONS,
  SCREEN_TYPES,
} from '../config/constants.js';
import { SLUG_REGEX, slugify } from '../services/displayPolicy.js';
import { softDeletePlugin } from './plugins/softDelete.js';

const { Schema } = mongoose;

/**
 * Phase 9 — HARDWARE DISCOVERY PROFILE. What is known about the physical controller, one fact per
 * field, each with HOW sure we are (unknown / reported / verified) and WHERE it came from.
 * It never holds controller passwords or keys: those stay on the gateway device (its own .env).
 */
const hardwareFieldSchema = new Schema(
  {
    value: { type: String, trim: true, maxlength: 300, default: '' },
    status: { type: String, enum: HARDWARE_FIELD_STATUS, default: 'unknown' },
    source: { type: String, enum: HARDWARE_FIELD_SOURCES, default: '' },
    note: { type: String, trim: true, maxlength: 300, default: '' },
  },
  { _id: false },
);
const hardwareProfileSchema = new Schema(
  {
    ...Object.fromEntries(HARDWARE_TEXT_FIELDS.map((f) => [f, { type: hardwareFieldSchema, default: () => ({}) }])),
    checklist: {
      controllerLabelRecorded: { type: Boolean, default: false },
      appScreensRecorded: { type: Boolean, default: false },
      vendorContacted: { type: Boolean, default: false },
      documentationReceived: { type: Boolean, default: false },
      networkAdminConsulted: { type: Boolean, default: false },
    },
    notes: { type: String, trim: true, maxlength: 2000, default: '' },
    updatedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    updatedAt: { type: Date, default: null },
  },
  { _id: false },
);

const screenSchema = new Schema(
  {
    name: { type: String, required: true, trim: true, minlength: 2, maxlength: 100 },
    code: { type: String, required: true, trim: true, uppercase: true, match: [/^[A-Z0-9_-]{2,30}$/, 'Invalid screen code'] },
    // Phase 5: URL id for the live display page, e.g. /display/main-gate
    slug: { type: String, required: true, trim: true, lowercase: true, match: [SLUG_REGEX, 'Use lowercase letters, digits and hyphens'] },
    screenType: { type: String, enum: SCREEN_TYPES, default: 'indoor_led' },
    orientation: { type: String, enum: ORIENTATIONS, default: 'landscape' },
    // Operational status set by admins (separate from measured connectivity below).
    displayStatus: { type: String, enum: DISPLAY_STATUSES, default: 'active' },
    campus: { type: Schema.Types.ObjectId, ref: 'Campus', required: true },
    building: { type: String, trim: true, maxlength: 100, default: '' },
    location: { type: String, trim: true, maxlength: 200, default: '' },
    // Departments allowed to target this screen (empty = campus-wide, admins/operators only).
    departments: [{ type: Schema.Types.ObjectId, ref: 'Department' }],
    dimensions: {
      widthPx: { type: Number, min: 8, max: 16384, required: true },
      heightPx: { type: Number, min: 8, max: 16384, required: true },
      physicalWidthMm: { type: Number, min: 1, default: null },
      physicalHeightMm: { type: Number, min: 1, default: null },
      pixelPitchMm: { type: Number, min: 0.5, max: 50, default: null }, // e.g. P10 outdoor = 10
    },
    controller: {
      brand: { type: String, enum: CONTROLLER_BRANDS, default: 'unknown' },
      model: { type: String, trim: true, maxlength: 100, default: '' },
      firmwareVersion: { type: String, trim: true, maxlength: 50, default: '' },
      protocol: { type: String, enum: CONTROLLER_PROTOCOLS, default: 'unknown' },
      // Set automatically: "simulated" for simulated screens, "other" for hardware if not given.
      connectionType: { type: String, enum: [...CONNECTION_TYPES, null], default: null },
      // Free-text notes from the site survey (e.g. "USB only, no LAN port").
      notes: { type: String, trim: true, maxlength: 1000, default: '' },
    },
    // Phase 9: hardware discovery (facts + confidence); see hardwareProfileSchema
    hardwareProfile: { type: hardwareProfileSchema, default: () => ({}) },
    gateway: { type: Schema.Types.ObjectId, ref: 'Gateway', default: null },
    integrationMode: { type: String, enum: INTEGRATION_MODES, default: 'simulated', required: true },
    // Demo records are sample data, never real connected hardware.
    isDemo: { type: Boolean, default: false },
    capabilities: {
      text: { type: Boolean, default: true },
      scrolling: { type: Boolean, default: true },
      image: { type: Boolean, default: true },
      video: { type: Boolean, default: false },
      displayConfirmation: { type: Boolean, default: false },
    },
    connectionStatus: { type: String, enum: CONNECTION_STATUS, default: 'unknown' },
    lastHeartbeatAt: { type: Date, default: null },
    lastStatusChangeAt: { type: Date, default: null },
    lastSuccessfulDeliveryAt: { type: Date, default: null },
    lastDisconnectAt: { type: Date, default: null }, // last simulated receiver / gateway drop
    lastContentUpdateAt: { type: Date, default: null },
    // Optional key that a live display page must present (?key=...). Only the hash is stored.
    displayKeyHash: { type: String, select: false, default: null },
    displayKeyPrefix: { type: String, default: null },
    notes: { type: String, trim: true, maxlength: 1000, default: '' },
    isActive: { type: Boolean, default: true },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true },
);

screenSchema.index({ code: 1 }, { unique: true, partialFilterExpression: { isDeleted: false } });
screenSchema.index({ slug: 1 }, { unique: true, partialFilterExpression: { isDeleted: false } });
screenSchema.index({ campus: 1, connectionStatus: 1 });
screenSchema.index({ gateway: 1 });
screenSchema.index({ departments: 1 });

screenSchema.pre('validate', function enforceIntegrationRules() {
  if (!this.slug && this.code) this.slug = slugify(this.code);
  if (this.integrationMode === 'hardware') {
    if (this.isDemo) {
      this.invalidate('isDemo', 'A demo screen cannot use hardware integration mode');
    }
    if (!this.gateway) {
      this.invalidate('gateway', 'Hardware screens must be associated with a gateway');
    }
    if (this.controller?.brand === 'simulated' || this.controller?.protocol === 'simulated' || this.controller?.connectionType === 'simulated') {
      this.invalidate('controller', 'Hardware screens cannot use the simulated controller');
    }
  }
  if (this.integrationMode === 'simulated') {
    this.set('controller.connectionType', 'simulated');
  } else if (!this.controller?.connectionType) {
    this.set('controller.connectionType', 'other');
  }
});

screenSchema.set('toJSON', {
  transform(_doc, ret) {
    delete ret.displayKeyHash;
    delete ret.__v;
    return ret;
  },
});

screenSchema.plugin(softDeletePlugin);

export const Screen = mongoose.models.Screen || mongoose.model('Screen', screenSchema);
