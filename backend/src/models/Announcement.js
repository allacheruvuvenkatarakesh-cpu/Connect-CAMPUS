import crypto from 'node:crypto';
import mongoose from 'mongoose';
import {
  ANIMATIONS,
  FONT_FAMILIES,
  TEMPLATES,
  TRANSITIONS,
  ANNOUNCEMENT_CATEGORIES,
  ANNOUNCEMENT_STATUS,
  ANNOUNCEMENT_STATUS_VALUES,
  CONTENT_TYPES,
  HEX_COLOR_REGEX,
  PRIORITIES,
} from '../config/constants.js';
import { env, isValidTimezone } from '../config/env.js';
import { softDeletePlugin } from './plugins/softDelete.js';

const { Schema } = mongoose;

const displaySettingsSchema = new Schema(
  {
    textColor: { type: String, default: '#FFD400', match: [HEX_COLOR_REGEX, 'textColor must be a hex color'] },
    backgroundColor: { type: String, default: '#000000', match: [HEX_COLOR_REGEX, 'backgroundColor must be a hex color'] },
    fontSizePx: { type: Number, default: 48, min: 8, max: 400 },
    fontWeight: { type: String, enum: ['normal', 'bold'], default: 'bold' },
    animation: { type: String, enum: ANIMATIONS, default: 'scroll_left' },
    scrollSpeed: { type: Number, default: 5, min: 1, max: 10 }, // 1 = slowest
    durationSeconds: { type: Number, default: 30, min: 3, max: 3600 }, // per rotation slot
    textAlign: { type: String, enum: ['left', 'center', 'right'], default: 'center' },
    // Phase 5
    fontFamily: { type: String, enum: FONT_FAMILIES, default: 'led_mono' },
    transition: { type: String, enum: TRANSITIONS, default: 'fade' },
    showLogo: { type: Boolean, default: false },
    logoPosition: { type: String, enum: ['left', 'right'], default: 'left' },
    mediaFit: { type: String, enum: ['contain', 'cover'], default: 'contain' },
  },
  { _id: false },
);

// Phase 7: one language version of an AI-assisted announcement (human-editable).
const languageVersionSchema = new Schema(
  {
    title: { type: String, trim: true, maxlength: 150, default: '' },
    description: { type: String, trim: true, maxlength: 2000, default: '' },
    text: { type: String, trim: true, maxlength: 1000, default: '' }, // the LED screen message
  },
  { _id: false },
);

// Phase 7: how the AI assistant was used. Informational + the human-review gate (see
// announcementPolicy.basicSubmissionProblems): AI text can only be submitted after a person
// confirms they reviewed it, and any later edit clears that confirmation.
const aiGenerationSchema = new Schema(
  {
    provider: { type: String, maxlength: 40, default: '' },
    model: { type: String, maxlength: 80, default: '' },
    promptVersion: { type: String, maxlength: 40, default: '' },
    inputMode: { type: String, enum: ['text', 'voice'], default: 'text' },
    inputLanguage: { type: String, enum: ['en', 'te'], default: 'en' },
    generatedAt: { type: Date, default: null },
    warnings: { type: [{ type: String, maxlength: 300 }], default: [] },
    missingInformation: { type: [{ type: String, maxlength: 200 }], default: [] },
    editedAfterGeneration: { type: Boolean, default: false },
    humanVerifiedAt: { type: Date, default: null },
    humanVerifiedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { _id: false },
);

/** Phase 8: provenance of an announcement drafted from ERP data. */
const erpSourceSchema = new Schema(
  {
    connection: { type: Schema.Types.ObjectId, ref: 'ErpConnection', required: true },
    record: { type: Schema.Types.ObjectId, ref: 'ErpRecord', required: true },
    type: { type: String, maxlength: 20, required: true },
    externalId: { type: String, maxlength: 120, required: true },
    version: { type: Number, required: true },
    mock: { type: Boolean, default: false }, // made from MOCK sample data
    importedAt: { type: Date, default: Date.now },
  },
  { _id: false },
);

const announcementSchema = new Schema(
  {
    title: { type: String, required: true, trim: true, minlength: 3, maxlength: 150 },
    description: { type: String, trim: true, maxlength: 2000, default: '' },
    category: { type: String, enum: ANNOUNCEMENT_CATEGORIES, required: true, default: 'general' },
    priority: { type: String, enum: PRIORITIES, default: 'normal' },
    contentType: { type: String, enum: CONTENT_TYPES, required: true, default: 'scrolling_text' },
    content: {
      text: { type: String, trim: true, maxlength: 1000, default: '' },
      media: { type: Schema.Types.ObjectId, ref: 'Media', default: null },
    },
    displaySettings: { type: displaySettingsSchema, default: () => ({}) },
    template: { type: String, enum: TEMPLATES, default: 'none' },
    targetScreens: [{ type: Schema.Types.ObjectId, ref: 'Screen' }],
    department: { type: Schema.Types.ObjectId, ref: 'Department', default: null },
    campus: { type: Schema.Types.ObjectId, ref: 'Campus', default: null },

    status: { type: String, enum: ANNOUNCEMENT_STATUS_VALUES, default: ANNOUNCEMENT_STATUS.DRAFT, index: true },

    // Workflow trail (detailed history lives in ApprovalLog / AuditLog)
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    submittedAt: { type: Date, default: null },
    approvedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    approvedAt: { type: Date, default: null },
    rejectedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    rejectedAt: { type: Date, default: null },
    rejectionReason: { type: String, trim: true, maxlength: 500, default: '' },
    approvalComment: { type: String, trim: true, maxlength: 500, default: '' },
    publishedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    publishedAt: { type: Date, default: null },

    // Emergency handling
    isEmergency: { type: Boolean, default: false },
    emergencyAuthorizedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    emergencyAuthorizedAt: { type: Date, default: null },

    // Display window (stored in UTC; entered as wall-clock time in `timezone`).
    // Required before submission; optional while drafting.
    startAt: { type: Date, default: null },
    endAt: { type: Date, default: null },
    timezone: {
      type: String,
      default: () => env.collegeTimezone,
      validate: { validator: isValidTimezone, message: (p) => `"${p.value}" is not a valid IANA timezone` },
    },
    expiredAt: { type: Date, default: null }, // when the system marked it expired

    lastEditedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    // Used to detect duplicate submissions from the same author.
    contentHash: { type: String, index: true },
    revision: { type: Number, default: 1 },

    // Phase 7: AI assistant (all optional; announcements written by hand are unchanged)
    originalText: { type: String, trim: true, maxlength: 2000, default: '' }, // what the user typed or said
    generatedByAI: { type: Boolean, default: false },
    primaryLanguage: { type: String, enum: ['en', 'te', 'both'], default: 'en' }, // what the screens show
    languageVersions: {
      en: { type: languageVersionSchema, default: null },
      te: { type: languageVersionSchema, default: null },
    },
    aiGenerationMetadata: { type: aiGenerationSchema, default: null },

    // Phase 8: targeting details shown to approvers (screens still decide where it is displayed)
    audience: { type: String, enum: ['all', 'students', 'staff'], default: 'all' },
    targetDepartments: { type: [{ type: Schema.Types.ObjectId, ref: 'Department' }], default: [] },
    // Phase 8: the ERP record this draft was made from (null for announcements written in the app)
    erpSource: { type: erpSourceSchema, default: null },
  },
  { timestamps: true },
);

announcementSchema.index({ status: 1, priority: 1, publishedAt: -1 });
announcementSchema.index({ status: 1, publishedAt: -1 }); // Phase 11: mobile feed (published, newest first)
announcementSchema.index({ targetScreens: 1, status: 1 });
announcementSchema.index({ createdBy: 1, createdAt: -1 });
announcementSchema.index({ department: 1, createdAt: -1 });
announcementSchema.index({ title: 'text', description: 'text' });
announcementSchema.index({ status: 1, endAt: 1 }); // expiry job
announcementSchema.index({ category: 1, status: 1, createdAt: -1 });
// Phase 8: at most one announcement per ERP record version (no duplicate drafts or notifications)
announcementSchema.index(
  { 'erpSource.record': 1, 'erpSource.version': 1 },
  { unique: true, partialFilterExpression: { 'erpSource.record': { $type: 'objectId' } } },
);

export function computeContentHash({ title, contentType, content }) {
  const basis = JSON.stringify({
    t: (title || '').trim().toLowerCase(),
    ct: contentType,
    tx: (content?.text || '').trim().toLowerCase(),
    m: content?.media ? String(content.media) : null,
  });
  return crypto.createHash('sha256').update(basis).digest('hex');
}

announcementSchema.pre('validate', function validateContent() {
  const isText = this.contentType === 'scrolling_text' || this.contentType === 'static_text';
  if (isText && !this.content?.text) {
    this.invalidate('content.text', 'Text is required for text announcements');
  }
  if (!isText && !this.content?.media) {
    this.invalidate('content.media', 'A media file is required for image/video announcements');
  }
  // Emergency category and emergency flag must agree.
  if (this.category === 'emergency' || this.isEmergency) {
    this.isEmergency = true;
    this.category = 'emergency';
    this.priority = 'emergency';
  } else if (this.priority === 'emergency') {
    this.invalidate('priority', 'Emergency priority is only allowed for emergency alerts');
  }
  if (this.startAt && this.endAt && this.endAt <= this.startAt) {
    this.invalidate('endAt', 'End time must be after the start time');
  }
  // Phase 4 invariant: nothing can be approved, scheduled or published without a recorded
  // approval — so rejected or never-reviewed content can never reach a screen.
  const needsApproval = [ANNOUNCEMENT_STATUS.APPROVED, ANNOUNCEMENT_STATUS.SCHEDULED, ANNOUNCEMENT_STATUS.PUBLISHED];
  if (needsApproval.includes(this.status) && (!this.approvedAt || !this.approvedBy)) {
    this.invalidate('status', `An announcement must be approved before it can be ${this.status}`);
  }
  if (this.status === ANNOUNCEMENT_STATUS.REJECTED && !this.rejectionReason) {
    this.invalidate('rejectionReason', 'A rejection reason is required');
  }
  this.contentHash = computeContentHash(this);
});

announcementSchema.plugin(softDeletePlugin);

export const Announcement = mongoose.models.Announcement || mongoose.model('Announcement', announcementSchema);
