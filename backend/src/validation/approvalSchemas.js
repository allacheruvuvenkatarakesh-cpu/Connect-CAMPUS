import { z } from 'zod';
import { ANNOUNCEMENT_CATEGORIES, APPROVAL_ACTIONS, NOTIFICATION_TYPES, PRIORITIES, PUSH_TOPICS } from '../config/constants.js';
import { sanitizeText } from '../utils/sanitize.js';

const int = (min, max, label) =>
  z.coerce.number({ invalid_type_error: `${label} must be a number` }).int().min(min).max(max);

export const approveSchema = z
  .object({
    comment: z
      .string()
      .transform(sanitizeText)
      .pipe(z.string().max(500, 'Comment must be at most 500 characters'))
      .optional()
      .default(''),
  })
  .strict();

export const rejectSchema = z
  .object({
    reason: z
      .string({ required_error: 'A rejection reason is required' })
      .transform(sanitizeText)
      .pipe(
        z
          .string()
          .min(5, 'Explain the reason in at least 5 characters so the author can fix it')
          .max(500, 'Reason must be at most 500 characters'),
      ),
  })
  .strict();

export const pendingQuery = z
  .object({
    page: int(1, 10000, 'page').optional().default(1),
    limit: int(1, 50, 'limit').optional().default(10),
    search: z.string().trim().max(100).optional(),
    category: z.enum(ANNOUNCEMENT_CATEGORIES).optional(),
    priority: z.enum(PRIORITIES).optional(),
    emergency: z.enum(['true', 'false']).optional(),
    sort: z.enum(['oldest', 'newest', 'priority', 'start_asc']).optional().default('oldest'),
  })
  .strict();

const actionList = z
  .string()
  .trim()
  .max(200)
  .transform((s) => s.split(',').map((x) => x.trim()).filter(Boolean))
  .pipe(z.array(z.enum(APPROVAL_ACTIONS, { errorMap: () => ({ message: 'Unknown action' }) })).max(6));

const isoDate = z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD');

export const historyQuery = z
  .object({
    page: int(1, 10000, 'page').optional().default(1),
    limit: int(1, 50, 'limit').optional().default(20),
    action: actionList.optional(),
    mine: z.enum(['true', 'false']).optional(),
    search: z.string().trim().max(100).optional(),
    from: isoDate.optional(),
    to: isoDate.optional(),
  })
  .strict();

export const notificationsQuery = z
  .object({
    page: int(1, 10000, 'page').optional().default(1),
    limit: int(1, 50, 'limit').optional().default(20),
    unread: z.enum(['true', 'false']).optional(),
    // Phase 10: notification history filters
    topic: z.enum(PUSH_TOPICS).optional(),
    type: z.enum(NOTIFICATION_TYPES).optional(),
  })
  .strict();
