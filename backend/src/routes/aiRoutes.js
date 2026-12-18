import express, { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { env } from '../config/env.js';
import { PERMISSIONS as P } from '../config/permissions.js';
import { generate, improve, status, summarize, transcribe, translate, validate } from '../controllers/aiController.js';
import { authenticate } from '../middleware/authMiddleware.js';
import { requireDb } from '../middleware/requireDb.js';
import { requirePermission } from '../middleware/roleMiddleware.js';
import { validateBody } from '../middleware/validationMiddleware.js';
import { generateSchema, improveSchema, summarizeSchema, translateSchema, validateSchema } from '../validation/aiSchemas.js';

/**
 * AI announcement assistant (Phase 7). Signed-in users with `ai:use` (Staff, Super Admin).
 *   GET  /api/ai/status                 is AI available? (never reveals the key)
 *   POST /api/ai/generate-announcement  instruction → bilingual draft + questions + warnings
 *   POST /api/ai/translate              EN ⇄ TE
 *   POST /api/ai/improve-announcement   clearer / formal / shorter / friendly / grammar
 *   POST /api/ai/summarize              short LED message
 *   POST /api/ai/validate-announcement  checks before saving (no AI needed unless useAi)
 *   POST /api/ai/transcribe             recorded speech → text (when the browser cannot do it)
 * None of these save, submit, approve or publish anything.
 * Rate limits are PER USER: AI_RATE_LIMIT_PER_MINUTE and AI_RATE_LIMIT_PER_DAY.
 */
const router = Router();

const limited = (windowMs, limit, what) =>
  rateLimit({
    windowMs,
    limit,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    keyGenerator: (req) => `ai:${req.user?.id ?? req.ip}`,
    message: { success: false, error: { code: 'RATE_LIMITED', message: `AI request limit reached (${limit} per ${what}). Please wait and try again.` } },
  });
const perMinute = limited(60_000, env.ai.rateLimitPerMinute, 'minute');
const perDay = limited(24 * 3600_000, env.ai.rateLimitPerDay, 'day');

router.use(requireDb, authenticate, requirePermission(P.AI_USE));

router.get('/status', status);
// Rule checks are free; when the user also asks the AI to compare EN/TE (useAi) it counts like any AI call.
const limitIfAi = (req, res, next) => (req.body?.useAi === true ? perMinute(req, res, (e) => (e ? next(e) : perDay(req, res, next))) : next());
router.post('/validate-announcement', validateBody(validateSchema), limitIfAi, validate);
router.post('/generate-announcement', perMinute, perDay, validateBody(generateSchema), generate);
router.post('/translate', perMinute, perDay, validateBody(translateSchema), translate);
router.post('/improve-announcement', perMinute, perDay, validateBody(improveSchema), improve);
router.post('/summarize', perMinute, perDay, validateBody(summarizeSchema), summarize);
router.post('/transcribe', perMinute, perDay, express.raw({ type: () => true, limit: env.ai.maxAudioBytes }), transcribe);

export default router;
