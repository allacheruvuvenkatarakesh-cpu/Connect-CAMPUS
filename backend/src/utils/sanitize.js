/**
 * Input sanitisation for user-entered text.
 * The frontend renders text with React (which escapes HTML), and LED controllers display plain
 * text, so markup has no legitimate use here: tags are removed rather than escaped.
 */

// Control characters, zero-width characters, line/paragraph separators and BOM.
// Built from ASCII escapes so the source file contains no invisible characters.
const CONTROL_CHARS = new RegExp('[\\u0000-\\u0008\\u000B\\u000C\\u000E-\\u001F\\u007F\\u200B-\\u200F\\u2028\\u2029\\uFEFF]', 'g');
const TAGS = /<\/?[a-z!][^>]*>/gi;

/** Multi-line text: strip tags and control characters, normalise newlines, trim. */
export function sanitizeText(value) {
  if (typeof value !== 'string') return value;
  return value
    .replace(/\r\n?/g, '\n')
    .replace(TAGS, '')
    .replace(CONTROL_CHARS, '')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/** Single-line text (titles): as above, plus newlines and repeated spaces collapsed. */
export function sanitizeLine(value) {
  if (typeof value !== 'string') return value;
  return sanitizeText(value).replace(/\s+/g, ' ');
}

/** Escape a user string for use inside a RegExp (search boxes). */
export function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Remove MongoDB operator keys ("$where", "$gt") and dotted keys from any object, recursively.
 * Prevents NoSQL operator injection through JSON bodies or query strings.
 */
export function stripMongoOperators(input) {
  if (Array.isArray(input)) return input.map(stripMongoOperators);
  if (input && typeof input === 'object' && !(input instanceof Date) && !Buffer.isBuffer(input)) {
    const out = {};
    for (const [k, v] of Object.entries(input)) {
      if (k.startsWith('$') || k.includes('.')) continue;
      out[k] = stripMongoOperators(v);
    }
    return out;
  }
  return input;
}
