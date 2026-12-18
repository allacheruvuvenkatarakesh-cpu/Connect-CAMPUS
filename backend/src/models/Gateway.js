import mongoose from 'mongoose';
import { CONNECTION_STATUS, GATEWAY_TYPES } from '../config/constants.js';
import { softDeletePlugin } from './plugins/softDelete.js';

const { Schema } = mongoose;

/**
 * A Gateway is a small computer on the college LAN (e.g. Raspberry Pi) that keeps an OUTBOUND
 * connection to the cloud backend and talks to local LED controllers through vendor adapters.
 * Gateway "online" means the gateway is reachable — it does NOT mean any LED is displaying content.
 */
const gatewaySchema = new Schema(
  {
    name: { type: String, required: true, trim: true, minlength: 2, maxlength: 100 },
    campus: { type: Schema.Types.ObjectId, ref: 'Campus', required: true },
    location: { type: String, trim: true, maxlength: 200, default: '' },
    type: { type: String, enum: GATEWAY_TYPES, default: 'simulated' },
    isSimulated: { type: Boolean, default: true },
    status: { type: String, enum: CONNECTION_STATUS, default: 'unknown' },
    lastHeartbeatAt: { type: Date, default: null },
    connectedAt: { type: Date, default: null },
    lastDisconnectAt: { type: Date, default: null },
    lastSeenIp: { type: String, default: null },
    softwareVersion: { type: String, trim: true, maxlength: 40, default: '' },
    // Gateway authenticates with an API key; only a hash is stored (Phase 8).
    apiKeyHash: { type: String, select: false, default: null },
    apiKeyPrefix: { type: String, default: null }, // first chars, for identification in UI only
    supportedAdapters: [{ type: String, trim: true, maxlength: 40 }],
    // Phase 9: what the gateway agent last reported about itself (validated, no secrets)
    agentInfo: {
      agentVersion: { type: String, maxlength: 40, default: '' },
      platform: { type: String, maxlength: 60, default: '' },
      queueDepth: { type: Number, min: 0, default: 0 },
      outboxDepth: { type: Number, min: 0, default: 0 },
      adapters: {
        type: [{ id: { type: String, maxlength: 40 }, label: { type: String, maxlength: 100 }, simulated: Boolean, _id: false }],
        default: [],
      },
      screens: {
        type: [{ screenId: { type: String, maxlength: 24 }, adapter: { type: String, maxlength: 40 }, simulated: Boolean, reachable: { type: Boolean, default: null }, detail: { type: String, maxlength: 200 }, _id: false }],
        default: [],
      },
      lastError: { type: String, maxlength: 300, default: '' },
      reportedAt: { type: Date, default: null },
    },
    // Phase 9: last connection test (round trip to the agent and its adapters)
    lastTest: {
      at: { type: Date, default: null },
      ok: { type: Boolean, default: null },
      code: { type: String, maxlength: 60, default: '' },
      detail: { type: String, maxlength: 300, default: '' },
      latencyMs: { type: Number, default: null },
      simulatedOnly: { type: Boolean, default: null },
    },
    isActive: { type: Boolean, default: true },
    registeredBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        delete ret.apiKeyHash;
        delete ret.__v;
        return ret;
      },
    },
  },
);

gatewaySchema.index({ campus: 1, status: 1 });
gatewaySchema.index({ apiKeyPrefix: 1 }, { sparse: true });
gatewaySchema.plugin(softDeletePlugin);

export const Gateway = mongoose.models.Gateway || mongoose.model('Gateway', gatewaySchema);
