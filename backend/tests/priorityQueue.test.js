import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { resolvePlaylist, tierOf } from '../src/services/priorityQueueService.js';

// Phase 6 — the priority queue that decides what each screen shows (pure; no database).
const T = new Date('2027-01-04T05:00:00Z');
const H = 3600_000;
let n = 0;
const item = (over = {}) => ({
  _id: `c${(n += 1)}`,
  status: 'active',
  source: 'manual',
  startAt: new Date(T.getTime() - H),
  endAt: new Date(T.getTime() + H),
  publishedAt: new Date(T.getTime() - 2 * H + n * 1000),
  snapshot: { title: over.title || `item ${n}`, priority: 'normal', isEmergency: false },
  ...over,
});
const titles = (list) => list.map((c) => c.snapshot.title);

const normal = () => item({ title: 'normal' });
const scheduled = (over = {}) => item({ title: 'scheduled', source: 'schedule', schedulePriority: 50, conflictPolicy: 'exclusive', ...over });
const high = () => item({ title: 'high', snapshot: { title: 'high', priority: 'high' } });
const emergency = (severity = 'high', over = {}) => item({ title: `emergency-${severity}`, source: 'emergency', snapshot: { title: `emergency-${severity}`, priority: 'emergency', isEmergency: true, severity }, ...over });

describe('tiers', () => {
  it('normal < scheduled < high < emergency', () => {
    assert.deepEqual([normal(), scheduled(), high(), emergency()].map(tierOf), [1, 2, 3, 4]);
  });

  it('rotation order follows the tiers', () => {
    const r = resolvePlaylist([normal(), scheduled(), high()], T);
    assert.deepEqual(titles(r.nowPlaying), ['high', 'scheduled', 'normal']);
    assert.equal(r.emergencyOverride, false);
  });
});

describe('emergency override and restore', () => {
  it('a live emergency shows ALONE on the screen, everything else is only suppressed', () => {
    const items = [normal(), scheduled(), high(), emergency('critical')];
    const r = resolvePlaylist(items, T);
    assert.deepEqual(titles(r.nowPlaying), ['emergency-critical']);
    assert.equal(r.emergencyOverride, true);
    assert.equal(r.suppressed.length, 3, 'nothing is deleted');
  });

  it('several emergencies: most severe first', () => {
    const r = resolvePlaylist([emergency('low'), emergency('critical'), emergency('medium')], T);
    assert.deepEqual(titles(r.nowPlaying), ['emergency-critical', 'emergency-medium', 'emergency-low']);
  });

  it('after expiry the scheduled content is back automatically', () => {
    const e = emergency('high', { endAt: new Date(T.getTime() + 10 * 60_000) });
    const items = [scheduled(), normal(), e];
    assert.deepEqual(titles(resolvePlaylist(items, T).nowPlaying), ['emergency-high']);
    const after = resolvePlaylist(items, new Date(T.getTime() + 11 * 60_000));
    assert.deepEqual(titles(after.nowPlaying), ['scheduled', 'normal']);
    assert.equal(after.emergencyOverride, false);
  });

  it('after cancellation (status removed) the scheduled content is back', () => {
    const e = emergency();
    e.status = 'removed';
    assert.deepEqual(titles(resolvePlaylist([scheduled(), e], T).nowPlaying), ['scheduled']);
  });

  it('a future emergency does not override yet, but is listed as upcoming', () => {
    const e = emergency('high', { startAt: new Date(T.getTime() + 30 * 60_000) });
    const r = resolvePlaylist([scheduled(), e], T);
    assert.deepEqual(titles(r.nowPlaying), ['scheduled']);
    assert.deepEqual(titles(r.upcoming), ['emergency-high']);
  });
});

describe('schedule priority rule', () => {
  it('overlapping "priority" schedules: only the highest plays; the lower resumes after', () => {
    const top = scheduled({ title: 'top', snapshot: { title: 'top', priority: 'normal' }, conflictPolicy: 'priority', schedulePriority: 90, endAt: new Date(T.getTime() + 15 * 60_000) });
    const low = scheduled({ title: 'low', snapshot: { title: 'low', priority: 'normal' }, conflictPolicy: 'priority', schedulePriority: 20 });
    const r = resolvePlaylist([low, top, normal()], T);
    assert.deepEqual(titles(r.nowPlaying), ['top', 'normal']);
    assert.deepEqual(titles(r.suppressed), ['low']);
    const later = resolvePlaylist([low, top, normal()], new Date(T.getTime() + 20 * 60_000));
    assert.deepEqual(titles(later.nowPlaying), ['low', 'normal']);
  });

  it('exclusive schedules are not affected by the rule', () => {
    const r = resolvePlaylist([scheduled({ title: 'a', snapshot: { title: 'a', priority: 'normal' } }), scheduled({ title: 'b', snapshot: { title: 'b', priority: 'normal' }, schedulePriority: 10 })], T);
    assert.equal(r.nowPlaying.length, 2);
  });
});

describe('windows', () => {
  it('only items whose window contains now are playing', () => {
    const past = item({ title: 'past', endAt: new Date(T.getTime() - 1) });
    const r = resolvePlaylist([past, normal()], T);
    assert.deepEqual(titles(r.nowPlaying), ['normal']);
  });
});
