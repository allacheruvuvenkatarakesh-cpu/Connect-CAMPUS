import { z } from 'zod';
import {
  ANIMATIONS,
  ANNOUNCEMENT_CATEGORIES,
  ANNOUNCEMENT_STATUS_VALUES,
  CONTENT_TYPES,
  FONT_FAMILIES,
  HEX_COLOR_REGEX,
  PRIORITIES,
  TEMPLATES,
  TRANSITIONS,
} from '../config/constants.js';
import { sanitizeLine, sanitizeText } from '../utils/sanitize.js';

const objectId = z.string().regex(/^[a-f0-9]{24}$/i, 'Invalid id');
const hex = z.string().trim().regex(HEX_COLOR_REGEX, 'Use a hex colour such as #FFD400');
const int = (min, max, label) =>
  z.coerce
    .number({ invalid_type_error: `${label} must be a number` })
    .int(`${label} must be a whole number`)
    .min(min, `${label} must be at least ${min}`)
    .max(max, `${label} must be at most ${max}`);

// Dates are validated here as strings; the service converts them in the college timezone.
const dateInput = z
  .string()
  .trim()
  .max(40)
  .regex(/^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(:\d{2}(\.\d{1,3})?)?(Z|[+-]\d{2}:?\d{2})?$/i, 'Use a date and time such as 2026-12-10T09:00');

const displaySettingsSchema = z
  .object({
    textColor: hex,
    backgroundColor: hex,
    fontSizePx: int(8, 400, 'Font size'),
    fontWeight: z.enum(['normal', 'bold']),
    animation: z.enum(ANIMATIONS),
    scrollSpeed: int(1, 10, 'Scroll speed'),
    durationSeconds: int(3, 3600, 'Display duration'),
    textAlign: z.enum(['left', 'center', 'right']),
    // Phase 5
    fontFamily: z.enum(FONT_FAMILIES),
    transition: z.enum(TRANSITIONS),
    showLogo: z.boolean(),
    logoPosition: z.enum(['left', 'right']),
    mediaFit: z.enum(['contain', 'cover']),
  })
  .partial()
  .strict();

const fields = {
  title: z
    .string({ required_error: 'Title is required' })
    .transform(sanitizeLine)
    .pipe(z.string().min(3, 'Title must be at least 3 characters').max(150, 'Title must be at most 150 characters')),
  description: z.string().transform(sanitizeText).pipe(z.string().max(2000, 'Description must be at most 2000 characters')),
  category: z.enum(ANNOUNCEMENT_CATEGORIES, { errorMap: () => ({ message: 'Choose a valid category' }) }),
  priority: z.enum(PRIORITIES, { errorMap: () => ({ message: 'Choose a valid priority' }) }),
  contentType: z.enum(CONTENT_TYPES, { errorMap: () => ({ message: 'Choose scrolling text, static text, image or video' }) }),
  // text = message on screen (required for text content, optional caption for image/video)
  // media = id returned by POST /api/media (required for image/video content)
  content: z
    .object({
      text: z
        .string()
        .transform(sanitizeText)
        .pipe(z.string().max(1000, 'Message must be at most 1000 characters'))
        .optional()
        .default(''),
      media: objectId.nullable().optional(),
    })
    .strict(),
  template: z.enum(TEMPLATES, { errorMap: () => ({ message: 'Unknown template' }) }),
  targetScreens: z.array(objectId).max(50, 'At most 50 screens').transform((ids) => [...new Set(ids.map((i) => i.toLowerCase()))]),
  startAt: dateInput.nullable(),
  endAt: dateInput.nullable(),
  displaySettings: displaySettingsSchema,
};

// Phase 7: AI assistant fields (optional). Generated text is sanitised like any user text.
const languageVersion = z
  .object({
    title: z.string().transform(sanitizeLine).pipe(z.string().max(150, 'Title must be at most 150 characters')).optional().default(''),
    description: z.string().transform(sanitizeText).pipe(z.string().max(2000, 'Description must be at most 2000 characters')).optional().default(''),
    displayText: z.string().transform(sanitizeText).pipe(z.string().max(1000, 'Message must be at most 1000 characters')).optional().default(''),
  })
  .strict();
const aiFields = {
  originalText: z.string().transform(sanitizeText).pipe(z.string().max(2000, 'Original text is too long')).optional(),
  generatedByAI: z.boolean().optional(),
  primaryLanguage: z.enum(['en', 'te', 'both']).optional(),
  languageVersions: z.object({ en: languageVersion.nullable().optional(), te: languageVersion.nullable().optional() }).strict().optional(),
  aiGeneration: z
    .object({
      provider: z.string().max(40).transform(sanitizeLine),
      model: z.string().max(80).transform(sanitizeLine),
      promptVersion: z.string().max(40).transform(sanitizeLine),
      inputMode: z.enum(['text', 'voice']).optional().default('text'),
      inputLanguage: z.enum(['en', 'te']).optional().default('en'),
      warnings: z.array(z.string().max(300).transform(sanitizeLine)).max(30).optional().default([]),
      missingInformation: z.array(z.string().max(200).transform(sanitizeLine)).max(10).optional().default([]),
    })
    .strict()
    .optional(),
  // "I have reviewed the AI text and translations" — sets humanVerifiedAt/By on this save.
  aiReviewConfirmed: z.boolean().optional(),
};
// Phase 8: who the announcement is for (shown to approvers; screens decide where it is displayed)
const targetingFields = {
  audience: z.enum(['all', 'students', 'staff']).optional(),
  targetDepartments: z.array(objectId).max(30, 'At most 30 departments').transform((ids) => [...new Set(ids.map((i) => i.toLowerCase()))]).optional(),
};

export const createAnnouncementSchema = z
  .object({
    title: fields.title,
    description: fields.description.optional(),
    category: fields.category,
    priority: fields.priority.optional(),
    contentType: fields.contentType.optional().default('scrolling_text'),
    content: fields.content,
    template: fields.template.optional(),
    targetScreens: fields.targetScreens.optional().default([]),
    startAt: fields.startAt.optional(),
    endAt: fields.endAt.optional(),
    displaySettings: fields.displaySettings.optional(),
    ...aiFields,
    ...targetingFields,
  })
  .strict()
  // Text content needs a message; image/video content needs an uploaded media file.
  .superRefine((v, ctx) => {
    const isMedia = v.contentType === 'image' || v.contentType === 'video';
    if (!isMedia && !v.content.text) ctx.addIssue({ code: 'custom', path: ['content', 'text'], message: 'Message is required' });
    if (isMedia && !v.content.media) {
      ctx.addIssue({ code: 'custom', path: ['content', 'media'], message: `Upload a ${v.contentType} first` });
    }
  });

export const updateAnnouncementSchema = z
  .object({
    title: fields.title.optional(),
    description: fields.description.optional(),
    category: fields.category.optional(),
    priority: fields.priority.optional(),
    contentType: fields.contentType.optional(),
    content: fields.content.optional(),
    template: fields.template.optional(),
    targetScreens: fields.targetScreens.optional(),
    startAt: fields.startAt.optional(),
    endAt: fields.endAt.optional(),
    displaySettings: fields.displaySettings.optional(),
    ...aiFields,
    ...targetingFields,
  })
  .strict()
  .refine((v) => Object.keys(v).length > 0, { message: 'Nothing to update' });

const SORTS = ['newest', 'oldest', 'start_asc', 'start_desc', 'updated', 'title'];
const statusList = z
  .string()
  .trim()
  .max(200)
  .transform((s) => s.split(',').map((x) => x.trim()).filter(Boolean))
  .pipe(z.array(z.enum(ANNOUNCEMENT_STATUS_VALUES, { errorMap: () => ({ message: 'Unknown status' }) })).max(7));

export const listAnnouncementsQuery = z
  .object({
    page: int(1, 10000, 'page').optional().default(1),
    limit: int(1, 50, 'limit').optional().default(10),
    search: z.string().trim().max(100).optional(),
    category: z.enum(ANNOUNCEMENT_CATEGORIES).optional(),
    status: statusList.optional(),
    priority: z.enum(PRIORITIES).optional(),
    mine: z.enum(['true', 'false']).optional(),
    // Phase 10: HOD review — only announcements of the user's own department
    department: z.enum(['mine']).optional(),
    sort: z.enum(SORTS).optional().default('newest'),
  })
  .strict();

export const historyQuery = z
  .object({
    page: int(1, 10000, 'page').optional().default(1),
    limit: int(1, 50, 'limit').optional().default(20),
  })
  .strict();
