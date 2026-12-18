// Pure unit tests for the display engine rules — no database needed.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  buildPlaylist,
  canAdvanceDelivery,
  deliveryLabel,
  mediaMatchesContent,
  publishTargetsDenial,
  screenPublishDenial,
  slugify,
  SLUG_REGEX,
  sniffMediaType,
} from '../src/services/displayPolicy.js';

const NOW = new Date('2026-12-08T10:00:00Z');
const h = (n) => new Date(NOW.getTime() + n * 3600e3);
const item = (title, over = {}) => ({
  title,
  status: 'active',
  startAt: h(-1),
  endAt: h(5),
  publishedAt: h(-2),
  snapshot: { priority: 'normal', isEmergency: false, ...(over.snapshot || {}) },
  ...over,
});
const titles = (list) => list.map((c) => c.title);

describe('playlist: what a screen shows right now', () => {
  it('plays only active items inside their window', () => {
    const p = buildPlaylist(
      [
        item('live'),
        item('future', { startAt: h(2) }),
        item('ended', { endAt: h(-0.5) }),
        item('removed', { status: 'removed' }),
        item('no window', { startAt: null, endAt: null }),
      ],
      NOW,
    );
    assert.deepEqual(titles(p.nowPlaying).sort(), ['live', 'no window']);
    assert.deepEqual(titles(p.upcoming), ['future']);
  });

  it('starts exactly at startAt and stops exactly at endAt', () => {
    assert.equal(buildPlaylist([item('x', { startAt: NOW })], NOW).nowPlaying.length, 1);
    assert.equal(buildPlaylist([item('x', { endAt: NOW })], NOW).nowPlaying.length, 0);
  });

  it('orders by priority, then most recent publication', () => {
    const p = buildPlaylist(
      [
        item('normal-old', { publishedAt: h(-5) }),
        item('high', { snapshot: { priority: 'high' } }),
        item('normal-new', { publishedAt: h(-0.1) }),
        item('low', { snapshot: { priority: 'low' } }),
      ],
      NOW,
    );
    assert.deepEqual(titles(p.nowPlaying), ['high', 'normal-new', 'normal-old', 'low']);
  });

  it('an active emergency overrides all normal content', () => {
    const p = buildPlaylist([item('normal'), item('fire', { snapshot: { isEmergency: true, priority: 'emergency' } })], NOW);
    assert.deepEqual(titles(p.nowPlaying), ['fire']);
    assert.equal(p.emergencyOverride, true);
  });

  it('a future emergency does not override yet', () => {
    const p = buildPlaylist([item('normal'), item('drill', { startAt: h(1), snapshot: { isEmergency: true } })], NOW);
    assert.deepEqual(titles(p.nowPlaying), ['normal']);
    assert.equal(p.emergencyOverride, false);
  });

  it('upcoming is limited to the look-ahead window and sorted by start', () => {
    const p = buildPlaylist([item('in 30h', { startAt: h(30), endAt: h(40) }), item('in 3h', { startAt: h(3) }), item('in 1h', { startAt: h(1) })], NOW);
    assert.deepEqual(titles(p.upcoming), ['in 1h', 'in 3h']);
  });
});

describe('delivery states move forward only, on evidence', () => {
  it('normal progression', () => {
    assert.ok(canAdvanceDelivery('queued', 'gateway_received'));
    assert.ok(canAdvanceDelivery('gateway_received', 'accepted_by_controller'));
    assert.ok(canAdvanceDelivery('accepted_by_controller', 'display_confirmed'));
    assert.ok(canAdvanceDelivery('queued', 'display_confirmed')); // a combined acknowledgement
  });

  it('never moves backwards or repeats', () => {
    assert.equal(canAdvanceDelivery('accepted_by_controller', 'gateway_received'), false);
    assert.equal(canAdvanceDelivery('gateway_received', 'queued'), false);
    assert.equal(canAdvanceDelivery('queued', 'queued'), false);
  });

  it('failed and display_confirmed are final for an attempt', () => {
    for (const to of ['queued', 'gateway_received', 'accepted_by_controller', 'display_confirmed', 'unknown']) {
      assert.equal(canAdvanceDelivery('failed', to), false, `failed → ${to}`);
    }
    assert.equal(canAdvanceDelivery('display_confirmed', 'failed'), false);
  });

  it('unknown can be resolved by a late acknowledgement or a failure', () => {
    assert.ok(canAdvanceDelivery('unknown', 'accepted_by_controller'));
    assert.ok(canAdvanceDelivery('unknown', 'display_confirmed'));
    assert.ok(canAdvanceDelivery('unknown', 'failed'));
    assert.equal(canAdvanceDelivery('unknown', 'queued'), false);
  });

  it('rejects made-up states', () => {
    assert.equal(canAdvanceDelivery('queued', 'shown_on_led'), false);
  });

  it('simulated deliveries are always labelled as simulated', () => {
    assert.equal(deliveryLabel('display_confirmed', true), 'Display confirmed (simulated)');
    assert.equal(deliveryLabel('gateway_received', false), 'Gateway received');
  });
});

describe('publishing rules', () => {
  const A = 'aaaaaaaaaaaaaaaaaaaaaaaa';
  const B = 'bbbbbbbbbbbbbbbbbbbbbbbb';
  const C = 'cccccccccccccccccccccccc';
  const ann = { targetScreens: [{ _id: A }, B] };

  it('only screens approved for the announcement can be selected', () => {
    assert.equal(publishTargetsDenial(ann, [A]), null);
    assert.equal(publishTargetsDenial(ann, [A, B]), null);
    assert.equal(publishTargetsDenial(ann, [A, C]).code, 'SCREEN_NOT_APPROVED');
  });

  it('at least one screen must be selected', () => {
    assert.equal(publishTargetsDenial(ann, []).statusCode, 400);
    assert.equal(publishTargetsDenial(ann, undefined).statusCode, 400);
  });

  it('screens under maintenance or disabled cannot receive content', () => {
    assert.equal(screenPublishDenial({ name: 'Gate', displayStatus: 'active' }), null);
    assert.equal(screenPublishDenial({ name: 'Gate', displayStatus: 'maintenance' }).code, 'SCREEN_UNAVAILABLE');
    assert.equal(screenPublishDenial({ name: 'Gate', displayStatus: 'disabled' }).code, 'SCREEN_UNAVAILABLE');
    assert.equal(screenPublishDenial({ name: 'Gate', isActive: false }).statusCode, 404);
    assert.equal(screenPublishDenial(null).statusCode, 404);
  });

  it('media kind must match the content type', () => {
    assert.ok(mediaMatchesContent('image', { kind: 'image' }));
    assert.equal(mediaMatchesContent('image', { kind: 'video' }), false);
    assert.equal(mediaMatchesContent('video', null), false);
    assert.ok(mediaMatchesContent('scrolling_text', null));
  });
});

describe('media validation by file content (magic bytes)', () => {
  const bytes = (...parts) => Buffer.concat(parts.map((p) => (typeof p === 'string' ? Buffer.from(p, 'latin1') : Buffer.from(p))));
  const pad = Buffer.alloc(16);

  it('recognises real images and videos', () => {
    assert.equal(sniffMediaType(bytes([0x89], 'PNG', [0x0d, 0x0a, 0x1a, 0x0a], pad)), 'image/png');
    assert.equal(sniffMediaType(bytes([0xff, 0xd8, 0xff, 0xe0], pad)), 'image/jpeg');
    assert.equal(sniffMediaType(bytes('GIF89a', pad)), 'image/gif');
    assert.equal(sniffMediaType(bytes('RIFF', [0, 0, 0, 0], 'WEBP', pad)), 'image/webp');
    assert.equal(sniffMediaType(bytes([0, 0, 0, 0x20], 'ftypisom', pad)), 'video/mp4');
    assert.equal(sniffMediaType(bytes([0x1a, 0x45, 0xdf, 0xa3], pad)), 'video/webm');
  });

  it('rejects executables, scripts and markup even if renamed', () => {
    assert.equal(sniffMediaType(bytes('MZ', [0x90, 0], pad)), null); // Windows .exe
    assert.equal(sniffMediaType(bytes([0x7f], 'ELF', pad)), null); // Linux binary
    assert.equal(sniffMediaType(bytes('<svg xmlns="http://www.w3.org/2000/svg">')), null);
    assert.equal(sniffMediaType(bytes('<!DOCTYPE html><script>')), null);
    assert.equal(sniffMediaType(bytes('#!/bin/sh\nrm -rf /tmp')), null);
    assert.equal(sniffMediaType(bytes([0, 0, 0, 0x20], 'ftypqt  ', pad)), null); // QuickTime
    assert.equal(sniffMediaType(Buffer.alloc(4)), null);
  });
});

describe('display slugs', () => {
  it('turns codes into URL-safe slugs', () => {
    assert.equal(slugify('MAIN-GATE'), 'main-gate');
    assert.equal(slugify('  CSE Dept LED #1 '), 'cse-dept-led-1');
    assert.ok(SLUG_REGEX.test('auditorium'));
    assert.equal(SLUG_REGEX.test('-bad-'), false);
    assert.equal(SLUG_REGEX.test('Has Space'), false);
  });
});
