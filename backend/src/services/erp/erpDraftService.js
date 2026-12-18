/**
 * ERP record → announcement DRAFT (Phase 8).
 *
 * The draft is created through the normal announcement service (same validation, screen
 * permissions, duplicate checks and audit), always with status "draft". It is never submitted,
 * approved or published here: a person reviews it and submits it for the Principal's approval.
 *
 * Optional Telugu: the existing Phase 7 AI module translates the English text. The draft is then
 * marked AI-generated, so the Phase 7 rule applies: it cannot be submitted until a person
 * confirms they reviewed the translation. If the AI is unavailable, an English-only draft is made.
 */
import { env } from '../../config/env.js';
import { Announcement, Department, ErpConnection, ErpRecord, Screen } from '../../models/index.js';
import { ApiError } from '../../utils/ApiError.js';
import { toZonedInputValue } from '../../utils/datetime.js';
import { createAnnouncementSchema } from '../../validation/announcementSchemas.js';
import { aiStatus, translateAnnouncement } from '../ai/aiService.js';
import { createAnnouncement, getAnnouncement } from '../announcementService.js';
import { recordAudit } from '../auditService.js';
import { buildDraft, isStillRelevant } from './erpPolicy.js';
import { ERP_ANNOUNCEABLE_TYPES } from '../../config/constants.js';

const BOTH = '  •  ';
const LIVE_STATUSES = ['draft', 'pending', 'approved', 'scheduled', 'published'];

/** Next quarter hour in college time, as "YYYY-MM-DDTHH:mm" (a display window default, not a fact). */
function nextQuarter(now) {
  const t = new Date(Math.ceil((now.getTime() + 60_000) / 900_000) * 900_000);
  return toZonedInputValue(t, env.collegeTimezone);
}

async function loadRecord(id) {
  const rec = await ErpRecord.findById(id).populate('connection', 'name mode isActive archivedAt').populate('announcement', 'title status');
  if (!rec) throw ApiError.notFound('Imported record not found');
  return rec;
}

/** Departments and active screens for the record's department codes. */
async function resolveTargets(codes) {
  if (!codes?.length) return { departments: [], screens: [], unknownCodes: [] };
  const depts = await Department.find({ code: { $in: codes } }).select('_id code name').lean();
  const found = new Set(depts.map((d) => d.code));
  const screens = depts.length ? await Screen.find({ departments: { $in: depts.map((d) => d._id) }, isActive: true }).select('_id name code').lean() : [];
  return { departments: depts, screens, unknownCodes: codes.filter((c) => !found.has(c)) };
}

/** What a draft from this record would look like (no AI call, nothing saved). */
export async function previewDraft(recordId, { now = new Date() } = {}) {
  const rec = await loadRecord(recordId);
  return { record: rec, ...(await draftParts(rec, now)) };
}

async function draftParts(rec, now) {
  const problems = [];
  if (!ERP_ANNOUNCEABLE_TYPES.includes(rec.type)) return { eligible: false, problems: ['Department records are reference data and do not become announcements'], draft: null };
  if (rec.status === 'invalid') return { eligible: false, problems: ['The ERP data for this record is invalid; fix it in the ERP and sync again'], draft: null };
  if (rec.status === 'removed') problems.push('The ERP no longer lists this record');
  if (rec.ignored) problems.push('This record is marked as ignored');
  const draft = buildDraft(rec.type, rec.data, { mock: rec.connection?.mode === 'mock' });
  const nowInput = toZonedInputValue(now, env.collegeTimezone);
  if (!isStillRelevant(rec.type, rec.data, nowInput)) problems.push('This record is already in the past');
  const targets = await resolveTargets(draft.departmentCodes);
  if (targets.unknownCodes.length) draft.missing.push(`No department with code ${targets.unknownCodes.join(', ')} in CampusConnect`);
  if (!targets.screens.length) draft.missing.push('LED screens (none matched the department — choose them before submitting)');
  if (!draft.endAt) draft.missing.push('End date and time');
  const existing = rec.announcement && LIVE_STATUSES.includes(rec.announcement.status) && rec.draftedVersion === rec.version ? rec.announcement : null;
  if (existing) problems.push(`An announcement already exists for this version ("${existing.title}", ${existing.status})`);
  return {
    eligible: problems.length === 0,
    problems,
    draft: { ...draft, startAt: nextQuarter(now), departments: targets.departments, screens: targets.screens },
  };
}

/**
 * Create the draft. `overrides` may set targetScreens, startAt, endAt, audience, translate.
 * @param user req.user-shaped object (must be allowed to create announcements)
 */
export async function createDraftFromRecord(user, recordId, overrides = {}, req = null, { auto = false, now = new Date() } = {}) {
  const rec = await loadRecord(recordId);
  if (!rec.connection || rec.connection.archivedAt) throw new ApiError(409, 'ERP_CONNECTION_ARCHIVED', 'The connection of this record was archived');
  const { eligible, problems, draft } = await draftParts(rec, now);
  if (!draft) throw new ApiError(422, 'ERP_RECORD_NOT_ELIGIBLE', problems[0]);
  if (!eligible) {
    const code = problems.some((p) => p.startsWith('An announcement already exists')) ? 'ERP_DRAFT_EXISTS' : problems.some((p) => p.includes('in the past')) ? 'ERP_RECORD_EXPIRED' : 'ERP_RECORD_NOT_ELIGIBLE';
    throw new ApiError(code === 'ERP_DRAFT_EXISTS' ? 409 : 422, code, problems.join('. '));
  }
  const mock = rec.connection.mode === 'mock';

  const body = {
    title: draft.title,
    description: draft.description,
    category: draft.category,
    priority: 'normal',
    contentType: 'scrolling_text',
    content: { text: draft.displayText },
    targetScreens: (overrides.targetScreens ?? draft.screens.map((s) => s._id)).map(String),
    startAt: overrides.startAt ?? draft.startAt,
    endAt: overrides.endAt ?? draft.endAt ?? null,
    audience: overrides.audience ?? draft.audience,
    targetDepartments: draft.departments.map((d) => String(d._id)),
    originalText: `ERP ${rec.type} ${rec.externalId}`,
    primaryLanguage: 'en',
    languageVersions: { en: { title: draft.title, description: draft.description, displayText: draft.displayText }, te: null },
  };

  const warnings = [...draft.missing];
  if (overrides.translate) {
    if (!aiStatus().enabled) warnings.push('Telugu not added: the AI assistant is not configured');
    else {
      try {
        const t = await translateAnnouncement({ title: draft.title, description: draft.description, displayText: draft.displayText, from: 'en', to: 'te' });
        const te = t.version;
        body.languageVersions.te = { title: te.title, description: te.description || '', displayText: te.displayText || '' };
        body.primaryLanguage = 'both';
        body.content.text = `${draft.displayText}${BOTH}${te.displayText || te.title}`.slice(0, 1000);
        body.generatedByAI = true; // Phase 7 rule: a person must confirm the translation before submitting
        body.aiGeneration = {
          provider: t.meta?.provider || 'ai',
          model: t.meta?.model || '',
          promptVersion: t.meta?.promptVersion || '',
          inputMode: 'text',
          inputLanguage: 'en',
          warnings: (t.warnings || []).map((w) => w.message || String(w)).slice(0, 30),
          missingInformation: draft.missing.slice(0, 10),
        };
        warnings.push(...(t.warnings || []).map((w) => `Telugu: ${w.message || w}`));
      } catch (err) {
        warnings.push(`Telugu not added: ${err.message}`);
      }
    }
  }

  const parsed = createAnnouncementSchema.parse(body);
  const erpSource = { connection: rec.connection._id, record: rec._id, type: rec.type, externalId: rec.externalId, version: rec.version, mock, importedAt: rec.firstSeenAt };
  let ann;
  try {
    ann = await createAnnouncement(user, parsed, req, { erpSource });
  } catch (err) {
    if (err?.code === 11000) throw new ApiError(409, 'ERP_DRAFT_EXISTS', 'A draft for this record version was just created');
    throw err;
  }
  await ErpRecord.updateOne({ _id: rec._id }, { $set: { announcement: ann._id, draftedVersion: rec.version, changedSinceDraft: false, status: 'draft_created' } });
  await recordAudit(req, {
    action: 'erp.record.draft',
    entityType: 'ErpRecord',
    entityId: rec._id,
    actor: user.id,
    message: `${auto ? 'Automatic' : 'Manual'} draft "${ann.title}" from ERP ${rec.type} ${rec.externalId} (v${rec.version}${mock ? ', MOCK' : ''})`,
    metadata: { announcement: String(ann._id), connection: String(rec.connection._id), translated: Boolean(body.generatedByAI), auto },
  });
  return { announcement: ann, warnings };
}

export async function setIgnored(user, recordId, ignored, req) {
  const rec = await ErpRecord.findByIdAndUpdate(recordId, { $set: { ignored: Boolean(ignored) } }, { new: true });
  if (!rec) throw ApiError.notFound('Imported record not found');
  await recordAudit(req, { action: ignored ? 'erp.record.ignore' : 'erp.record.unignore', entityType: 'ErpRecord', entityId: rec._id, message: `${ignored ? 'Ignored' : 'Restored'} ERP ${rec.type} ${rec.externalId}` });
  return rec;
}

// ---------------------------------------------------------------- listing

export function toRecordDTO(r) {
  const o = typeof r.toObject === 'function' ? r.toObject() : r;
  return {
    _id: o._id,
    connection: o.connection?.name ? { _id: o.connection._id, name: o.connection.name, mode: o.connection.mode } : o.connection,
    type: o.type,
    externalId: o.externalId,
    version: o.version,
    data: o.data,
    status: o.status,
    validationErrors: o.validationErrors || [],
    department: o.department?.code ? { _id: o.department._id, code: o.department.code, name: o.department.name } : o.department,
    ignored: o.ignored,
    announcement: o.announcement?.title ? { _id: o.announcement._id, title: o.announcement.title, status: o.announcement.status } : o.announcement,
    draftedVersion: o.draftedVersion,
    changedSinceDraft: o.changedSinceDraft,
    firstSeenAt: o.firstSeenAt,
    lastSeenAt: o.lastSeenAt,
  };
}

const POP = [
  { path: 'connection', select: 'name mode' },
  { path: 'department', select: 'code name' },
  { path: 'announcement', select: 'title status' },
];

export async function listRecords({ connection, type, status, q, changed, page = 1, limit = 25 }) {
  const filter = {};
  if (connection) filter.connection = connection;
  if (type) filter.type = type;
  if (status === 'ignored') filter.ignored = true;
  else if (status) filter.status = status;
  if (changed) filter.changedSinceDraft = true;
  if (q) {
    const rx = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    filter.$or = [{ externalId: rx }, { 'data.title': rx }, { 'data.subject': rx }, { 'data.name': rx }, { 'data.company': rx }];
  }
  const [items, total] = await Promise.all([ErpRecord.find(filter).sort({ updatedAt: -1 }).skip((page - 1) * limit).limit(limit).populate(POP).lean(), ErpRecord.countDocuments(filter)]);
  return { items: items.map(toRecordDTO), total, page, limit };
}

export async function getRecordDetail(user, id, { now = new Date() } = {}) {
  const rec = await ErpRecord.findById(id).populate(POP);
  if (!rec) throw ApiError.notFound('Imported record not found');
  const parts = await draftParts(rec, now);
  let announcement = null;
  if (rec.announcement?._id) {
    try {
      const a = await getAnnouncement(user, rec.announcement._id);
      announcement = { _id: a._id, title: a.title, status: a.status, approvedAt: a.approvedAt, rejectionReason: a.rejectionReason, generatedByAI: a.generatedByAI };
    } catch {
      announcement = { _id: rec.announcement._id, title: rec.announcement.title, status: rec.announcement.status };
    }
  }
  const history = await Announcement.find({ 'erpSource.record': rec._id }).select('title status erpSource.version createdAt').sort({ createdAt: -1 }).limit(10).lean();
  return {
    record: toRecordDTO(rec),
    preview: parts.draft ? { ...parts.draft, departments: parts.draft.departments.map((d) => ({ _id: d._id, code: d.code, name: d.name })), screens: parts.draft.screens.map((s) => ({ _id: s._id, name: s.name, code: s.code })) } : null,
    eligible: parts.eligible,
    problems: parts.problems,
    announcement,
    draftHistory: history.map((h) => ({ _id: h._id, title: h.title, status: h.status, version: h.erpSource?.version, createdAt: h.createdAt })),
    connectionMock: rec.connection?.mode === 'mock',
  };
}

export async function connectionExists(id) {
  return Boolean(await ErpConnection.exists({ _id: id }));
}
