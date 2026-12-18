import { z } from 'zod';
import { ANNOUNCEMENT_CATEGORIES, PRIORITIES } from '../config/constants.js';
import { env } from '../config/env.js';
import { IMPROVE_GOALS } from '../services/ai/prompts.js';
import { sanitizeLine, sanitizeText } from '../utils/sanitize.js';

// Strict request schemas for /api/ai/* (unknown fields are rejected).
const lang = z.enum(['en', 'te'], { errorMap: () => ({ message: 'Language must be "en" (English) or "te" (Telugu)' }) });
const text = (max, label) => z.string().transform(sanitizeText).pipe(z.string().max(max, `${label} is too long`));
const line = (max, label) => z.string().transform(sanitizeLine).pipe(z.string().max(max, `${label} is too long`));
const maxIn = env.ai.maxInputChars;

export const generateSchema = z
  .object({
    instruction: text(maxIn, 'Text').pipe(z.string().min(5, 'Write or say at least a few words about the announcement')),
    inputLanguage: lang.optional().default('en'),
    inputMode: z.enum(['text', 'voice']).optional().default('text'),
  })
  .strict();

const versionFields = {
  title: line(150, 'Title').pipe(z.string().min(1, 'Title is required')),
  description: text(2000, 'Description').optional().default(''),
  displayText: text(1000, 'Screen message').optional().default(''),
};

export const translateSchema = z
  .object({ ...versionFields, from: lang, to: lang })
  .strict()
  .refine((v) => v.from !== v.to, { message: 'Choose two different languages', path: ['to'] });

export const improveSchema = z
  .object({
    ...versionFields,
    language: lang,
    goal: z.enum(IMPROVE_GOALS).optional().default('clearer'),
    note: line(200, 'Note').optional().default(''),
    originalText: text(maxIn, 'Original text').optional().default(''),
  })
  .strict();

export const summarizeSchema = z
  .object({
    text: text(maxIn, 'Text').pipe(z.string().min(5, 'Nothing to summarise')),
    language: lang,
    maxChars: z.coerce.number().int().min(40).max(1000).optional().default(160),
  })
  .strict();

const version = z.object({ title: line(150, 'Title').optional().default(''), description: text(2000, 'Description').optional().default(''), displayText: text(1000, 'Screen message').optional().default('') }).strict();

export const validateSchema = z
  .object({
    title: line(200, 'Title').optional().default(''),
    description: text(2500, 'Description').optional().default(''),
    displayText: text(1200, 'Screen message').optional().default(''),
    category: z.enum(ANNOUNCEMENT_CATEGORIES).optional(),
    priority: z.enum(PRIORITIES).optional(),
    startAt: z.string().max(40).nullable().optional(),
    endAt: z.string().max(40).nullable().optional(),
    originalText: text(maxIn, 'Original text').optional().default(''),
    generatedByAI: z.boolean().optional().default(false),
    languageVersions: z.object({ en: version.optional(), te: version.optional() }).strict().optional().default({}),
    useAi: z.boolean().optional().default(false),
  })
  .strict();
