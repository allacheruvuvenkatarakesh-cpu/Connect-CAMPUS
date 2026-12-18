import { Department } from '../models/index.js';
import { recordAudit } from '../services/auditService.js';
import {
  aiStatus,
  generateAnnouncement,
  improveAnnouncement,
  summarizeAnnouncement,
  transcribeSpeech,
  translateAnnouncement,
  validateAnnouncement,
} from '../services/ai/aiService.js';
import { ok } from '../utils/apiResponse.js';

/**
 * /api/ai handlers. Every call is audited with sizes, provider, model, latency and outcome —
 * NOT with the text itself (it may contain personal details). Failures are audited too, then the
 * stable error code is returned to the browser (no provider internals, never the API key).
 */
async function audited(req, action, chars, fn) {
  try {
    const result = await fn();
    await recordAudit(req, { action, entityType: 'AI', message: `${action} (${chars} chars)`, metadata: { chars, ...(result.meta ? { provider: result.meta.provider, model: result.meta.model, latencyMs: result.meta.latencyMs, mock: result.meta.mock, warnings: result.warnings?.length ?? result.issues?.length ?? 0 } : {}) } });
    return result;
  } catch (err) {
    await recordAudit(req, { action, entityType: 'AI', outcome: 'failure', message: `${action} failed: ${err.code || 'ERROR'}`, metadata: { chars, code: err.code || null } });
    if (err.retryAfter) req.res?.set('Retry-After', String(err.retryAfter));
    throw err;
  }
}

const loadDepartments = () => Department.find({ isActive: { $ne: false } }).select('name code').lean();

// GET /api/ai/status
export async function status(_req, res) {
  return ok(res, aiStatus());
}

// POST /api/ai/generate-announcement
export async function generate(req, res) {
  const departments = await loadDepartments();
  const result = await audited(req, 'ai.generate', req.body.instruction.length, () => generateAnnouncement(req.body, { departments }));
  return ok(res, { ...result, inputMode: req.body.inputMode });
}

// POST /api/ai/translate
export async function translate(req, res) {
  const chars = req.body.title.length + req.body.description.length + req.body.displayText.length;
  return ok(res, await audited(req, 'ai.translate', chars, () => translateAnnouncement(req.body)));
}

// POST /api/ai/improve-announcement
export async function improve(req, res) {
  const chars = req.body.title.length + req.body.description.length + req.body.displayText.length;
  return ok(res, await audited(req, 'ai.improve', chars, () => improveAnnouncement(req.body)));
}

// POST /api/ai/summarize
export async function summarize(req, res) {
  return ok(res, await audited(req, 'ai.summarize', req.body.text.length, () => summarizeAnnouncement(req.body)));
}

// POST /api/ai/validate-announcement  (deterministic checks; useAi adds a model comparison of EN/TE)
export async function validate(req, res) {
  const { useAi, ...draft } = req.body;
  const run = () => validateAnnouncement(draft, { useAi });
  return ok(res, useAi ? await audited(req, 'ai.validate', draft.description.length, run) : await run());
}

// POST /api/ai/transcribe   raw audio body; header X-Speech-Language: en | te
export async function transcribe(req, res) {
  const language = String(req.get('x-speech-language') || 'en').toLowerCase() === 'te' ? 'te' : 'en';
  const buffer = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
  return ok(res, await audited(req, 'ai.transcribe', buffer.length, () => transcribeSpeech({ buffer, language })));
}
