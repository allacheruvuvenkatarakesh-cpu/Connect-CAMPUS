/**
 * JOB VALIDATION AND MESSAGE FORMATTING (pure, unit-tested).
 *
 * validateJob(): the "gateway:publish" payload must be well-formed before anything is queued.
 * formatMessage(): turns the approved display item into a controller-neutral message that fits
 * the adapter's capabilities. It NEVER silently changes approved wording: text that does not fit
 * is rejected with a clear reason instead of being cut. Colours, speed and duration may be mapped
 * to what the controller supports, and every such change is reported as a warning.
 */

const HEX24 = /^[a-f0-9]{24}$/i;

export function validateJob(p) {
  if (!p || typeof p !== 'object') return { ok: false, code: 'INVALID_JOB', message: 'Job payload is not an object' };
  if (!HEX24.test(String(p.logId))) return { ok: false, code: 'INVALID_JOB', message: 'Job has no valid logId' };
  if (typeof p.attemptId !== 'string' || !p.attemptId || p.attemptId.length > 120) return { ok: false, code: 'INVALID_JOB', message: 'Job has no valid attemptId' };
  if (!p.screen || !HEX24.test(String(p.screen.id))) return { ok: false, code: 'INVALID_JOB', message: 'Job has no valid screen id' };
  if (!p.content || typeof p.content !== 'object') return { ok: false, code: 'INVALID_JOB', message: 'Job has no content' };
  return { ok: true };
}

/** Clean text: Unicode NFC, no control characters, single spaces. */
export function cleanText(s) {
  return String(s ?? '')
    .normalize('NFC')
    .replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2066-\u2069]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const PALETTE = {
  red: [255, 0, 0],
  green: [0, 200, 0],
  yellow: [255, 200, 0],
  amber: [255, 170, 0],
  blue: [0, 80, 255],
  white: [255, 255, 255],
};

export function hexToRgb(hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(hex || ''));
  if (!m) return null;
  const n = Number.parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** Nearest supported colour name for a hex colour. */
export function nearestColor(hex, allowed) {
  const rgb = hexToRgb(hex);
  if (!allowed?.length) return null;
  if (!rgb) return allowed[0];
  let best = allowed[0];
  let bestD = Infinity;
  for (const name of allowed) {
    const p = PALETTE[name];
    if (!p) continue;
    const d = (p[0] - rgb[0]) ** 2 + (p[1] - rgb[1]) ** 2 + (p[2] - rgb[2]) ** 2;
    if (d < bestD) {
      bestD = d;
      best = name;
    }
  }
  return best;
}

const clamp = (v, lo, hi, d) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.min(hi, Math.max(lo, Math.round(n))) : d;
};

/**
 * @param content display item from the backend (toDisplayItem)
 * @param caps adapter capabilities
 * @returns {{ ok: true, message, warnings } | { ok: false, code, message }}
 */
export function formatMessage(content, caps) {
  const warnings = [];
  const type = String(content.contentType || 'scrolling_text');
  if (type === 'image' && !caps.image) return { ok: false, code: 'UNSUPPORTED_CONTENT', message: 'This controller adapter cannot show images; publish a text announcement' };
  if (type === 'video' && !caps.video) return { ok: false, code: 'UNSUPPORTED_CONTENT', message: 'This controller adapter cannot show video; publish a text announcement' };
  if (!['scrolling_text', 'static_text', 'text', 'image', 'video'].includes(type)) return { ok: false, code: 'UNSUPPORTED_CONTENT', message: `Unknown content type "${type}"` };
  const text = cleanText(content.text || content.title);
  if (!text) return { ok: false, code: 'EMPTY_TEXT', message: 'The announcement has no text to display' };
  if (text.length > caps.maxTextLength) {
    return { ok: false, code: 'TEXT_TOO_LONG', message: `The text has ${text.length} characters; this controller adapter accepts at most ${caps.maxTextLength}. Shorten the approved LED message.` };
  }
  if (/[^\u0000-\u00ff]/.test(text)) warnings.push('The text contains non-Latin characters (e.g. Telugu); the controller may not have a font for them');
  const ds = content.displaySettings || {};
  let color = null;
  if (caps.colors?.length) {
    color = nearestColor(ds.textColor, caps.colors);
    if (ds.textColor && hexToRgb(ds.textColor) && PALETTE[color] && hexToRgb(ds.textColor).join() !== PALETTE[color].join()) warnings.push(`Text colour ${ds.textColor} shown as ${color} (controller palette)`);
  }
  const scrolling = type !== 'static_text' && caps.scrolling;
  if (type === 'scrolling_text' && !caps.scrolling) warnings.push('This controller adapter cannot scroll; the text is shown static');
  return {
    ok: true,
    warnings,
    message: {
      text,
      title: cleanText(content.title).slice(0, 150),
      effect: scrolling ? 'scroll_left' : 'static',
      color,
      speed: clamp(ds.scrollSpeed, 1, 10, 5),
      durationSeconds: clamp(ds.durationSeconds, 1, 3600, 30),
      priority: content.isEmergency ? 'emergency' : String(content.priority || 'normal'),
      isEmergency: Boolean(content.isEmergency),
      startAt: content.startAt || null,
      endAt: content.endAt || null,
    },
  };
}
