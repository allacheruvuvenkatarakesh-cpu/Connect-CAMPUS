import { AI_CATEGORIES, AiError, extractJson } from './aiPolicy.js';

/**
 * AI PROVIDERS (configurable with AI_PROVIDER):
 *   openai    OpenAI-compatible HTTP API (OPENAI_BASE_URL, OPENAI_API_KEY, OPENAI_MODEL,
 *             OPENAI_TRANSCRIBE_MODEL). Uses plain fetch — no SDK, no key in the browser.
 *   mock      deterministic, offline, clearly labelled "MOCK" output — for development and tests
 *             without a key. Never use it in production.
 *   disabled  every AI endpoint answers 503 AI_NOT_CONFIGURED.
 * Errors are mapped to stable codes the UI understands:
 *   AI_NOT_CONFIGURED (503), AI_TIMEOUT (504), AI_PROVIDER_RATE_LIMITED (503), AI_PROVIDER_AUTH (502),
 *   AI_PROVIDER_ERROR (502), AI_INVALID_RESPONSE (502), AI_REFUSED (422)
 * Network errors, timeouts, 5xx and unreadable JSON are retried (AI_MAX_RETRIES, default 1).
 */

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

export class OpenAIProvider {
  constructor(cfg, fetchImpl = globalThis.fetch) {
    this.cfg = cfg;
    this.fetch = fetchImpl;
    this.name = 'openai';
    this.model = cfg.model;
    this.mock = false;
  }

  isConfigured() {
    return Boolean(this.cfg.apiKey);
  }

  assertConfigured() {
    if (!this.isConfigured()) throw new AiError(503, 'AI_NOT_CONFIGURED', 'The AI assistant is not configured on the server (OPENAI_API_KEY is missing). You can still write the announcement yourself.');
  }

  async request(path, init) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.cfg.timeoutMs);
    try {
      const res = await this.fetch(`${this.cfg.baseUrl}${path}`, {
        ...init,
        headers: { Authorization: `Bearer ${this.cfg.apiKey}`, ...(init.headers || {}) },
        signal: controller.signal,
      });
      const body = await res.text();
      if (res.ok) return body;
      const retryAfter = Number(res.headers.get('retry-after')) || undefined;
      if (res.status === 401 || res.status === 403) throw new AiError(502, 'AI_PROVIDER_AUTH', 'The AI provider rejected the API key. An administrator must check OPENAI_API_KEY.');
      if (res.status === 429) throw new AiError(503, 'AI_PROVIDER_RATE_LIMITED', 'The AI provider is busy or the quota is used up. Please try again shortly.', { retryAfter });
      if (res.status >= 500) throw new AiError(502, 'AI_PROVIDER_ERROR', `The AI provider had a problem (HTTP ${res.status}). Please try again.`, { retryable: true });
      throw new AiError(502, 'AI_PROVIDER_ERROR', `The AI provider refused the request (HTTP ${res.status}).`);
    } catch (err) {
      if (err instanceof AiError) throw err;
      if (err?.name === 'AbortError') throw new AiError(504, 'AI_TIMEOUT', 'The AI service took too long to answer. Please try again.', { retryable: true });
      throw new AiError(502, 'AI_PROVIDER_ERROR', 'Could not reach the AI service. Check the server’s internet connection.', { retryable: true });
    } finally {
      clearTimeout(timer);
    }
  }

  async withRetries(fn) {
    let last;
    for (let attempt = 0; attempt <= this.cfg.maxRetries; attempt += 1) {
      try {
        return await fn(attempt);
      } catch (err) {
        last = err;
        if (!err.retryable || attempt === this.cfg.maxRetries) break;
        await wait(200 * 2 ** attempt);
      }
    }
    throw last;
  }

  /** Chat completion that must return one JSON object. Returns { data, usage, model, latencyMs, attempts }. */
  async chatJson({ system, user }) {
    this.assertConfigured();
    const started = Date.now();
    let attempts = 0;
    const result = await this.withRetries(async () => {
      attempts += 1;
      const text = await this.request('/chat/completions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: this.cfg.model,
          temperature: this.cfg.temperature,
          response_format: { type: 'json_object' },
          messages: [
            { role: 'system', content: system },
            { role: 'user', content: user },
          ],
        }),
      });
      let payload;
      try {
        payload = JSON.parse(text);
      } catch {
        throw new AiError(502, 'AI_INVALID_RESPONSE', 'The AI service returned an unreadable answer', { retryable: true });
      }
      const msg = payload?.choices?.[0]?.message;
      if (msg?.refusal) throw new AiError(422, 'AI_REFUSED', 'The AI service declined this request. Please rephrase the text.');
      if (typeof msg?.content !== 'string' || !msg.content.trim()) throw new AiError(502, 'AI_INVALID_RESPONSE', 'The AI service returned an empty answer', { retryable: true });
      return { data: extractJson(msg.content), usage: payload.usage || null, model: payload.model || this.cfg.model };
    });
    return { ...result, latencyMs: Date.now() - started, attempts };
  }

  /** Speech-to-text for recorded audio (English or Telugu). */
  async transcribe({ buffer, mime, ext, language }) {
    this.assertConfigured();
    const started = Date.now();
    const result = await this.withRetries(async () => {
      const form = new FormData();
      form.append('file', new Blob([buffer], { type: mime }), `speech.${ext}`);
      form.append('model', this.cfg.transcribeModel);
      form.append('language', language);
      form.append('response_format', 'json');
      const text = await this.request('/audio/transcriptions', { method: 'POST', body: form });
      try {
        return { text: String(JSON.parse(text).text || '') };
      } catch {
        throw new AiError(502, 'AI_INVALID_RESPONSE', 'The speech service returned an unreadable answer', { retryable: true });
      }
    });
    return { ...result, model: this.cfg.transcribeModel, latencyMs: Date.now() - started };
  }
}

/** Offline stand-in. Every text it produces starts with "[MOCK]" so it cannot be mistaken for real AI output. */
export class MockProvider {
  constructor() {
    this.name = 'mock';
    this.model = 'mock-1';
    this.mock = true;
  }

  isConfigured() {
    return true;
  }

  async chatJson({ system, user }) {
    const text = user.match(/<user_text>\n([\s\S]*?)\n<\/user_text>/)?.[1] ?? '';
    let data;
    if (system.includes('Task: turn the user')) {
      const lower = text.toLowerCase();
      const category = /exam|test|internal/.test(lower) ? 'examination' : /holiday|leave/.test(lower) ? 'holidays' : /placement|drive|recruit/.test(lower) ? 'placements' : /fest|event|workshop|seminar/.test(lower) ? 'college_events' : 'general';
      const sentence = text.trim().replace(/\s+/g, ' ');
      const title = sentence.split(' ').slice(0, 8).join(' ');
      const code = (text.match(/\b[A-Z]{2,5}\b/) || [null])[0];
      data = {
        versions: {
          en: { title: `[MOCK] ${title}`, description: `[MOCK] ${sentence} All concerned are requested to take note.`, displayText: `[MOCK] ${sentence}` },
          te: { title: `[MOCK] ప్రకటన: ${title}`, description: `[MOCK] గమనిక: ${sentence}`, displayText: `[MOCK] గమనిక: ${sentence}` },
        },
        category: AI_CATEGORIES.includes(category) ? category : 'general',
        departmentCode: code,
        audience: /student/.test(lower) ? 'Students' : 'All',
        priority: category === 'examination' ? 'high' : 'normal',
        suggestedEndAt: null,
        expiryReason: null,
        missingInformation: /\d{1,2}[:.]\d{2}|\bam\b|\bpm\b/.test(lower) ? [] : ['At what time?'],
      };
    } else if (system.includes('Task: translate')) {
      const v = JSON.parse(text);
      const to = /to Telugu/.test(system) ? 'te' : 'en';
      const tag = to === 'te' ? '[MOCK తెలుగు] ' : '[MOCK English] ';
      data = { title: `${tag}${v.title}`, description: `${tag}${v.description}`, displayText: `${tag}${v.displayText}` };
    } else if (system.includes('Task: improve')) {
      const v = JSON.parse(text);
      data = { title: `[MOCK] ${String(v.title).replace(/^\[MOCK\]\s*/, '')}`, description: v.description, displayText: v.displayText };
    } else if (system.includes('Task: summarise')) {
      const max = Number(system.match(/at most (\d+) characters/)?.[1] ?? 160);
      data = { summary: `[MOCK] ${text.replace(/\s+/g, ' ')}`.slice(0, max) };
    } else {
      data = { issues: [] };
    }
    return { data, usage: null, model: this.model, latencyMs: 0, attempts: 1 };
  }

  async transcribe({ language }) {
    return { text: language === 'te' ? '[MOCK] రేపు CSE రెండో సంవత్సరం విద్యార్థులకు అంతర్గత పరీక్ష ఉంది' : '[MOCK] Tomorrow CSE second-year students have an internal examination', model: 'mock-1', latencyMs: 0 };
  }
}

export function createProvider(cfg, fetchImpl) {
  if (cfg.provider === 'disabled') return null;
  if (cfg.provider === 'mock') return new MockProvider();
  return new OpenAIProvider(cfg, fetchImpl);
}

/** The provider, or 503 AI_NOT_CONFIGURED when AI is disabled or has no key. */
export function requireProvider(provider) {
  if (!provider) throw new AiError(503, 'AI_NOT_CONFIGURED', 'The AI assistant is turned off on this server (AI_PROVIDER=disabled). You can still write the announcement yourself.');
  if (!provider.isConfigured()) provider.assertConfigured();
  return provider;
}
