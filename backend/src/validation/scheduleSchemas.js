import { z } from 'zod';
import {
  CONFLICT_POLICIES,
  DATE_YMD_REGEX,
  EMERGENCY_STATUS_VALUES,
  RECURRENCE_TYPES,
  RECURRENCE_UNITS,
  SCHEDULE_STATUSES,
  SEVERITIES,
  TIME_HHMM_REGEX,
} from '../config/constants.js';
import { isValidTimezone } from '../config/env.js';
import { sanitizeLine, sanitizeText } from '../utils/sanitize.js';

const objectId = z.string().regex(/^[a-f0-9]{24}$/i, 'Invalid id');
const ymd = (label) => z.string().regex(DATE_YMD_REGEX, `${label} must be YYYY-MM-DD`);
const hhmm = (label) => z.string().regex(TIME_HHMM_REGEX, `${label} must be HH:mm (24-hour)`);
const int = (min, max, label) =>
  z.coerce.number({ invalid_type_error: `${label} must be a number` }).int(`${label} must be a whole number`).min(min, `${label} must be at least ${min}`).max(max, `${label} must be at most ${max}`);
const list = (values) =>
  z
    .string()
    .transform((s) => s.split(',').map((x) => x.trim()).filter(Boolean))
    .pipe(z.array(z.enum(values)).max(values.length));

// ------------------------------------------------------------------ schedules

const recurrence = z
  .object({
    type: z.enum(RECURRENCE_TYPES).default('none'),
    daysOfWeek: z.array(z.coerce.number().int().min(0).max(6)).max(7).optional().default([]),
    interval: int(1, 52, 'Repeat interval').optional().default(1),
    unit: z.enum(RECURRENCE_UNITS).optional().default('day'),
    exceptDates: z.array(ymd('Skipped date')).max(366).optional().default([]),
  })
  .strict();

const scheduleFields = {
  screenIds: z.array(objectId).min(1, 'Choose at least one screen').max(50, 'At most 50 screens'),
  startDate: ymd('Start date'),
  endDate: ymd('End date'),
  startTime: hhmm('Start time'),
  endTime: hhmm('End time'),
  timezone: z.string().refine(isValidTimezone, 'Unknown timezone').optional(),
  recurrence: recurrence.optional(),
  priority: int(1, 100, 'Priority').optional(),
  conflictPolicy: z.enum(CONFLICT_POLICIES).optional(),
  notes: z.string().transform(sanitizeText).pipe(z.string().max(500, 'Notes are too long')).optional(),
};

export const createScheduleSchema = z.object({ announcementId: objectId, ...scheduleFields }).strict();

export const updateScheduleSchema = z
  .object(Object.fromEntries(Object.entries(scheduleFields).map(([k, v]) => [k, v.optional()])))
  .strict()
  .refine((b) => Object.keys(b).length > 0, 'Nothing to update');

export const previewScheduleSchema = z.object({ announcementId: objectId, excludeId: objectId.optional(), ...scheduleFields }).strict();

export const cancelScheduleSchema = z
  .object({ reason: z.string().transform(sanitizeLine).pipe(z.string().max(500, 'Reason is too long')).optional().default('') })
  .strict();

export const listSchedulesQuery = z
  .object({
    page: int(1, 10000, 'page').optional().default(1),
    limit: int(1, 100, 'limit').optional().default(20),
    view: z.enum(['upcoming', 'active', 'completed', 'cancelled', 'failed', 'all']).optional(),
    status: list(SCHEDULE_STATUSES).optional(),
    screen: objectId.optional(),
    announcement: objectId.optional(),
    search: z.string().trim().max(100).optional(),
  })
  .strict();

export const calendarQuery = z
  .object({
    from: ymd('from'),
    to: ymd('to'),
    screen: objectId.optional(),
  })
  .strict();

// ------------------------------------------------------------------ emergency alerts

const when = z.string().trim().min(10, 'Invalid date').max(40);

export const createEmergencySchema = z
  .object({
    title: z.string().transform(sanitizeLine).pipe(z.string().min(3, 'Title must be at least 3 characters').max(120, 'Title is too long')),
    message: z.string().transform(sanitizeText).pipe(z.string().min(3, 'Message must be at least 3 characters').max(500, 'Message is too long (500 max)')),
    severity: z.enum(SEVERITIES, { errorMap: () => ({ message: 'Choose a severity: critical, high, medium or low' }) }),
    targetScreens: z.array(objectId).min(1, 'Choose at least one screen').max(100),
    startAt: when.optional(),
    endAt: when,
    approveAndPublish: z.boolean().optional().default(false),
  })
  .strict();

export const approveEmergencySchema = z
  .object({
    comment: z.string().transform(sanitizeLine).pipe(z.string().max(500)).optional().default(''),
    publishNow: z.boolean().optional().default(false),
  })
  .strict();

const reasonField = z.string().transform(sanitizeLine).pipe(z.string().min(3, 'Please give a reason (at least 3 characters)').max(500, 'Reason is too long'));
export const rejectEmergencySchema = z.object({ reason: reasonField }).strict();
export const cancelEmergencySchema = z.object({ reason: reasonField }).strict();

export const listEmergencyQuery = z
  .object({
    page: int(1, 10000, 'page').optional().default(1),
    limit: int(1, 100, 'limit').optional().default(20),
    status: list(EMERGENCY_STATUS_VALUES).optional(),
    severity: list(SEVERITIES).optional(),
    search: z.string().trim().max(100).optional(),
    from: ymd('from').optional(),
    to: ymd('to').optional(),
  })
  .strict();
