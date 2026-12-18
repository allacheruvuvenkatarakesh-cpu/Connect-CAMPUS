/**
 * Pure display-engine rules — no database, no I/O, fully unit-tested
 * (tests/displayPolicy.test.js).
 */
import { DELIVERY_STATES as D } from '../config/constants.js';
import { ApiError } from '../utils/ApiError.js';
import { resolvePlaylist } from './priorityQueueService.js';

const idOf = (v) => String(v?._id ?? v);

// ------------------------------------------------------------------ playlist

/**
 * Decide what a screen shows at `now`.
 *  - only `active` items whose window contains now are playing
 *  - if ANY emergency item is playing, ONLY emergencies play (override)
 *  - order: tier (emergency → high → scheduled → normal), then priority, then most recent
 *  - `upcoming`: active items starting within `lookaheadMs` (sent to displays so they can
 *    switch exactly on time even if the network drops)
 * See services/priorityQueueService.js for the full rules.
 */
export function buildPlaylist(items, now = new Date(), options = {}) {
  // Phase 6: the priority queue (tiers, emergency override, schedule priority rule) decides.
  return resolvePlaylist(items, now, options);
}

// ------------------------------------------------------------------ delivery states

const RANK = { [D.QUEUED]: 0, [D.GATEWAY_RECEIVED]: 1, [D.ACCEPTED_BY_CONTROLLER]: 2, [D.DISPLAY_CONFIRMED]: 3 };

/**
 * Delivery states only move forward, and only on evidence.
 *  - progress: queued → gateway_received → accepted_by_controller → display_confirmed
 *  - `unknown` (no acknowledgement in time) may later be resolved by a late acknowledgement
 *  - `failed` and `display_confirmed` are final for that attempt (retry = a new attempt)
 */
export function canAdvanceDelivery(from, to) {
  if (from === to) return false;
  if (from === D.FAILED || from === D.DISPLAY_CONFIRMED) return false;
  if (to === D.FAILED) return true;
  if (to === D.UNKNOWN) return from !== D.UNKNOWN;
  if (!(to in RANK)) return false;
  if (from === D.UNKNOWN) return RANK[to] >= RANK[D.GATEWAY_RECEIVED];
  return RANK[to] > RANK[from];
}

/** Human label used by API and UI. A simulated delivery is always labelled as simulated. */
export function deliveryLabel(state, isSimulated) {
  const base = {
    [D.QUEUED]: 'Queued',
    [D.GATEWAY_RECEIVED]: 'Gateway received',
    [D.ACCEPTED_BY_CONTROLLER]: 'Controller accepted',
    [D.DISPLAY_CONFIRMED]: 'Display confirmed',
    [D.FAILED]: 'Failed',
    [D.UNKNOWN]: 'Unknown',
  }[state] || state;
  return isSimulated ? `${base} (simulated)` : base;
}

// ------------------------------------------------------------------ publishing rules

/** Screens an approved announcement may be published to: only those the Principal approved. */
export function publishTargetsDenial(ann, screenIds) {
  if (!Array.isArray(screenIds) || screenIds.length === 0) {
    return new ApiError(400, 'VALIDATION_ERROR', 'Select at least one screen', [{ field: 'screenIds', message: 'Select at least one screen' }]);
  }
  const approved = new Set((ann.targetScreens || []).map(idOf));
  const outside = screenIds.map(String).filter((id) => !approved.has(id));
  if (outside.length) {
    return new ApiError(409, 'SCREEN_NOT_APPROVED', 'Only screens that were approved for this announcement can be selected', [
      { field: 'screenIds', message: `Not approved for this announcement: ${outside.length} screen(s)` },
    ]);
  }
  return null;
}

/** A screen must be active (not under maintenance / disabled) to receive content. */
export function screenPublishDenial(screen) {
  if (!screen || screen.isActive === false) return ApiError.notFound('Screen not found');
  if (screen.displayStatus && screen.displayStatus !== 'active') {
    return new ApiError(409, 'SCREEN_UNAVAILABLE', `${screen.name} is ${screen.displayStatus}; content cannot be published to it`);
  }
  return null;
}

/** Media type must match the content type of the announcement. */
export function mediaMatchesContent(contentType, media) {
  if (contentType === 'image') return media?.kind === 'image';
  if (contentType === 'video') return media?.kind === 'video';
  return true;
}

// ------------------------------------------------------------------ media validation

/**
 * Identify a file by its first bytes ("magic numbers"), ignoring the claimed name and type.
 * Returns the real MIME type or null. Executables, scripts, SVG/HTML etc. return null.
 */
export function sniffMediaType(buf) {
  if (!buf || buf.length < 12) return null;
  const b = (i) => buf[i];
  const ascii = (start, len) => buf.subarray(start, start + len).toString('latin1');
  if (b(0) === 0x89 && ascii(1, 3) === 'PNG' && b(4) === 0x0d && b(5) === 0x0a) return 'image/png';
  if (b(0) === 0xff && b(1) === 0xd8 && b(2) === 0xff) return 'image/jpeg';
  if (ascii(0, 6) === 'GIF87a' || ascii(0, 6) === 'GIF89a') return 'image/gif';
  if (ascii(0, 4) === 'RIFF' && ascii(8, 4) === 'WEBP') return 'image/webp';
  if (ascii(4, 4) === 'ftyp') {
    const brand = ascii(8, 4);
    if (['isom', 'iso2', 'mp41', 'mp42', 'avc1', 'M4V ', 'dash', 'iso5', 'iso6', 'mmp4'].includes(brand)) return 'video/mp4';
    return null; // e.g. QuickTime/HEIC — not allowed
  }
  if (b(0) === 0x1a && b(1) === 0x45 && b(2) === 0xdf && b(3) === 0xa3) return 'video/webm';
  return null;
}

// ------------------------------------------------------------------ identifiers

/** URL slug for /display/<slug>: lowercase letters, digits and hyphens. */
export function slugify(value) {
  return String(value || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
}

export const SLUG_REGEX = /^[a-z0-9](?:[a-z0-9-]{0,38}[a-z0-9])?$/;

// ------------------------------------------------------------------ templates

/**
 * Announcement templates = display presets (colours, font, header label). The display engine
 * applies them; explicit displaySettings on the announcement override the preset.
 */
export const TEMPLATE_PRESETS = Object.freeze({
  none: {},
  exam_notice: { label: 'EXAMINATION', textColor: '#FFFFFF', backgroundColor: '#0B1F4B', accent: '#FFD400', fontFamily: 'sans' },
  holiday: { label: 'HOLIDAY', textColor: '#14532D', backgroundColor: '#ECFDF5', accent: '#16A34A', fontFamily: 'rounded' },
  event: { label: 'COLLEGE EVENT', textColor: '#FFFFFF', backgroundColor: '#4C1D95', accent: '#F0ABFC', fontFamily: 'rounded' },
  placement: { label: 'PLACEMENTS', textColor: '#FFFFFF', backgroundColor: '#064E3B', accent: '#34D399', fontFamily: 'sans' },
  department_notice: { label: 'DEPARTMENT NOTICE', textColor: '#0B1F4B', backgroundColor: '#F1F5F9', accent: '#2A4A8F', fontFamily: 'serif' },
  emergency_alert: { label: 'EMERGENCY', textColor: '#FFFFFF', backgroundColor: '#B91C1C', accent: '#FDE047', fontFamily: 'condensed' },
});
