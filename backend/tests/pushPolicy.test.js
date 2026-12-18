// Phase 10: pure push-notification rules (no database, no network).
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { ANNOUNCEMENT_CATEGORIES, NOTIFICATION_TYPES, PUSH_TOPICS } from '../src/config/constants.js';
import {
  ALL_CATEGORIES_HAVE_TOPICS,
  announcementTargetsUser,
  buildPushPayload,
  deviceLabelFromUserAgent,
  endpointHash,
  feedForMeFilter,
  inQuietHours,
  mergePreferences,
  normalisePreferences,
  platformFromUserAgent,
  priorityForAnnouncement,
  pushDecision,
  recipientFilterForAnnouncement,
  safeAppPath,
  topicForNotification,
  validateSubscription,
} from '../src/services/pushPolicy.js';

const CSE = 'cccccccccccccccccccccccc';
const ECE = 'dddddddddddddddddddddddd';
const AUTHOR = 'aaaaaaaaaaaaaaaaaaaaaaaa';
const P256 = Buffer.concat([Buffer.from([4]), Buffer.alloc(64, 7)]).toString('base64url');
const AUTH = Buffer.alloc(16, 9).toString('base64url');
const sub = (endpoint, keys = { p256dh: P256, auth: AUTH }) => ({ endpoint, keys });
const HOSTS = ['fcm.googleapis.com', 'updates.push.services.mozilla.com', '*.push.apple.com'];

describe('topics', () => {
  it('every announcement category and every notification type maps to a known topic', () => {
    assert.equal(ALL_CATEGORIES_HAVE_TOPICS, true);
    for (const c of ANNOUNCEMENT_CATEGORIES) assert.ok(PUSH_TOPICS.includes(topicForNotification({ type: 'announcement_new', category: c })), c);
    for (const t of NOTIFICATION_TYPES) assert.ok(PUSH_TOPICS.includes(topicForNotification({ type: t })), t);
  });
  it('maps the important cases', () => {
    assert.equal(topicForNotification({ type: 'announcement_new', category: 'examination' }), 'examination');
    assert.equal(topicForNotification({ type: 'announcement_new', category: 'placements' }), 'placements');
    assert.equal(topicForNotification({ type: 'announcement_new', category: 'emergency' }), 'emergency');
    assert.equal(topicForNotification({ type: 'emergency_alert' }), 'emergency');
    assert.equal(topicForNotification({ type: 'announcement_approved' }), 'approvals');
    assert.equal(topicForNotification({ type: 'announcement_rejected' }), 'approvals');
    assert.equal(topicForNotification({ type: 'led_delivery_failed' }), 'led_operations');
    assert.equal(topicForNotification({ type: 'something_new' }), 'important');
  });
  it('priority of announcements', () => {
    assert.equal(priorityForAnnouncement({ isEmergency: true }), 'emergency');
    assert.equal(priorityForAnnouncement({ category: 'emergency' }), 'emergency');
    assert.equal(priorityForAnnouncement({ priority: 'high' }), 'high');
    assert.equal(priorityForAnnouncement({ priority: 'low' }), 'normal');
  });
});

describe('preferences', () => {
  it('defaults: everything on, quiet hours off', () => {
    const p = normalisePreferences(undefined);
    assert.equal(p.pushEnabled, true);
    for (const t of PUSH_TOPICS) assert.equal(p.topics[t], true);
    assert.equal(p.quietHours.enabled, false);
  });
  it('emergency stays on even if stored off; bad times fall back', () => {
    const p = normalisePreferences({ topics: { emergency: false, placements: false }, quietHours: { enabled: true, start: '25:00', end: 'x' } });
    assert.equal(p.topics.emergency, true);
    assert.equal(p.topics.placements, false);
    assert.equal(p.quietHours.start, '22:00');
    assert.equal(p.quietHours.end, '07:00');
  });
  it('merge: switching emergency off is refused; same start/end refused; other changes applied', () => {
    assert.equal(mergePreferences({}, { topics: { emergency: false } }).error.code, 'TOPIC_LOCKED');
    assert.equal(mergePreferences({}, { quietHours: { enabled: true, start: '08:00', end: '08:00' } }).error.code, 'VALIDATION_ERROR');
    const { preferences } = mergePreferences({ topics: { holidays: false } }, { pushEnabled: false, topics: { placements: false } });
    assert.equal(preferences.pushEnabled, false);
    assert.equal(preferences.topics.holidays, false, 'existing choice kept');
    assert.equal(preferences.topics.placements, false);
    assert.equal(preferences.topics.examination, true);
  });
});

describe('quiet hours and push decision', () => {
  // 2026-12-18T17:30Z = 23:00 in Asia/Kolkata; 2026-12-18T06:30Z = 12:00 IST
  const night = new Date('2026-12-18T17:30:00Z');
  const noon = new Date('2026-12-18T06:30:00Z');
  const quiet = { enabled: true, start: '22:00', end: '07:00' };
  it('quiet hours across midnight, in the college timezone', () => {
    assert.equal(inQuietHours(quiet, night, 'Asia/Kolkata'), true);
    assert.equal(inQuietHours(quiet, noon, 'Asia/Kolkata'), false);
    assert.equal(inQuietHours({ enabled: true, start: '09:00', end: '17:00' }, noon, 'Asia/Kolkata'), true);
    assert.equal(inQuietHours({ ...quiet, enabled: false }, night, 'Asia/Kolkata'), false);
  });
  it('decision matrix', () => {
    const d = (preferences, topic, priority = 'normal', now = noon, providerEnabled = true) => pushDecision({ preferences, topic, priority, now, timeZone: 'Asia/Kolkata', providerEnabled }).status;
    assert.equal(d({}, 'examination'), 'pending');
    assert.equal(d({}, 'examination', 'normal', noon, false), 'disabled');
    assert.equal(d({ pushEnabled: false }, 'examination'), 'disabled');
    assert.equal(d({ topics: { examination: false } }, 'examination'), 'skipped_preference');
    assert.equal(d({ quietHours: quiet }, 'examination', 'normal', night), 'skipped_quiet_hours');
    // Emergencies ignore the master switch, topics and quiet hours...
    assert.equal(d({ pushEnabled: false, quietHours: quiet }, 'emergency', 'emergency', night), 'pending');
    assert.equal(d({ pushEnabled: false }, 'general', 'emergency'), 'pending');
    // ...but not a server without a push provider.
    assert.equal(d({}, 'emergency', 'emergency', noon, false), 'disabled');
  });
});

describe('targeting', () => {
  const users = [
    { _id: '1', role: 'student', department: CSE, isActive: true },
    { _id: '2', role: 'student', department: ECE, isActive: true },
    { _id: '3', role: 'staff', department: CSE, isActive: true },
    { _id: '4', role: 'hod', department: ECE, isActive: true },
    { _id: '5', role: 'principal', department: null, isActive: true },
    { _id: '6', role: 'student', department: CSE, isActive: false },
    { _id: AUTHOR, role: 'staff', department: CSE, isActive: true },
  ];
  const who = (ann) => users.filter((u) => announcementTargetsUser(ann, u)).map((u) => u._id);
  it('audience × department', () => {
    assert.deepEqual(who({ audience: 'all', targetDepartments: [], createdBy: AUTHOR }), ['1', '2', '3', '4', '5']);
    assert.deepEqual(who({ audience: 'students', targetDepartments: [], createdBy: AUTHOR }), ['1', '2']);
    assert.deepEqual(who({ audience: 'staff', targetDepartments: [], createdBy: AUTHOR }), ['3', '4', '5']);
    assert.deepEqual(who({ audience: 'students', targetDepartments: [CSE], createdBy: AUTHOR }), ['1']);
    assert.deepEqual(who({ audience: 'all', targetDepartments: [ECE], createdBy: AUTHOR }), ['2', '4']);
  });
  it('the database filter expresses the same rule', () => {
    const f = recipientFilterForAnnouncement({ audience: 'students', targetDepartments: [CSE], createdBy: AUTHOR });
    assert.deepEqual(f.$and[0], { isActive: true });
    assert.deepEqual(f.$and[1], { role: { $in: ['student'] } });
    assert.deepEqual(f.$and[2], { department: { $in: [CSE] } });
    assert.deepEqual(f.$and[3], { _id: { $ne: AUTHOR } });
    const staff = recipientFilterForAnnouncement({ audience: 'staff', targetDepartments: [] });
    assert.deepEqual(staff.$and[1], { role: { $nin: ['student'] } });
  });
  it('feed "for me": students only all/students audience; department match or untargeted', () => {
    const s = feedForMeFilter({ role: 'student', department: CSE });
    assert.deepEqual(s.$and[0], { audience: { $in: ['all', 'students'] } });
    assert.deepEqual(s.$and[1], { $or: [{ targetDepartments: { $size: 0 } }, { targetDepartments: CSE }] });
    const noDept = feedForMeFilter({ role: 'staff', department: null });
    assert.deepEqual(noDept.$and[1], { targetDepartments: { $size: 0 } });
    assert.deepEqual(noDept.$and[0].audience.$in.sort(), ['all', 'staff', 'students']);
  });
});

describe('payload: no confidential data', () => {
  const now = new Date('2026-12-18T10:00:00Z');
  it('workflow notifications carry only a generic title and no announcement text or reasons', () => {
    const n = { _id: 'n1', type: 'announcement_rejected', title: 'Announcement rejected', message: '"Secret staff meeting": reason — budget figures wrong', link: '/announcements/abc' };
    for (const language of ['en', 'te']) {
      const p = buildPushPayload(n, { language, now });
      const json = JSON.stringify(p);
      assert.ok(!json.includes('Secret'), 'no title of the draft');
      assert.ok(!json.includes('budget'), 'no rejection reason');
      assert.equal(p.emergency, false);
      assert.ok(p.url.startsWith('/m/n/n1?to='));
    }
    assert.equal(buildPushPayload(n, { now }).title, 'Your announcement needs changes');
    assert.equal(buildPushPayload(n, { language: 'te', now }).title, 'మీ ప్రకటనలో మార్పులు అవసరం');
  });
  it('published announcements and emergency alerts use their public text, clipped, with expiry', () => {
    const n = { _id: 'n2', type: 'announcement_new', title: 'Semester exams from 5 Jan', message: 'x'.repeat(400), link: '/m/announcements/a1', topic: 'examination', dedupeKey: 'announcement:a1' };
    const p = buildPushPayload(n, { now, ttlSeconds: 3600 });
    assert.equal(p.title, 'Semester exams from 5 Jan');
    assert.ok(p.body.length <= 140);
    assert.equal(p.expiresAt, '2026-12-18T11:00:00.000Z');
    assert.equal(buildPushPayload(n, { now, language: 'te', localized: { title: 'సెమిస్టర్ పరీక్షలు', message: 'వివరాలు' } }).title, 'సెమిస్టర్ పరీక్షలు');
    const e = buildPushPayload({ _id: 'n3', type: 'emergency_alert', title: 'Fire drill', message: 'Leave Block A', priority: 'emergency', topic: 'emergency', entityId: 'al1', link: '/m' }, { now });
    assert.equal(e.emergency, true);
    assert.equal(e.tag, 'emergency-al1');
    assert.ok(Buffer.byteLength(JSON.stringify(e)) < 3000, 'payload stays small');
  });
  it('links are app paths only (no open redirects)', () => {
    assert.equal(safeAppPath('/m/announcements/1'), '/m/announcements/1');
    for (const bad of ['//evil.example', 'https://evil.example', 'javascript:alert(1)', '/a b', '']) assert.equal(safeAppPath(bad), '/m/notifications', bad);
  });
});

describe('subscriptions', () => {
  const v = (s, opts = {}) => validateSubscription(s, { allowedHosts: HOSTS, ...opts });
  it('accepts known push services over https', () => {
    assert.equal(v(sub('https://fcm.googleapis.com/fcm/send/abc')).ok, true);
    assert.equal(v(sub('https://web.push.apple.com/QGx')).ok, true);
  });
  it('refuses other hosts, http, credentials in URL, and bad keys', () => {
    assert.equal(v(sub('https://evil.example/push')).error.field, 'subscription.endpoint');
    assert.equal(v(sub('https://push.apple.com.evil.example/x')).ok, false);
    assert.equal(v(sub('http://fcm.googleapis.com/fcm/send/abc')).ok, false);
    assert.equal(v(sub('https://u:p@fcm.googleapis.com/x')).ok, false);
    assert.equal(v(sub('not a url')).ok, false);
    assert.equal(v(sub('https://fcm.googleapis.com/x', { p256dh: AUTH, auth: AUTH })).error.field, 'subscription.keys.p256dh');
    assert.equal(v(sub('https://fcm.googleapis.com/x', { p256dh: P256, auth: P256 })).error.field, 'subscription.keys.auth');
    assert.equal(v(null).ok, false);
  });
  it('localhost only when insecure endpoints are explicitly allowed (tests/development)', () => {
    assert.equal(v(sub('http://127.0.0.1:9999/push/1')).ok, false);
    assert.equal(v(sub('http://127.0.0.1:9999/push/1'), { allowInsecure: true }).ok, true);
    assert.equal(v(sub('http://10.0.0.5/push/1'), { allowInsecure: true }).ok, false, 'never other private hosts');
  });
  it('endpoint hash is stable and does not reveal the endpoint', () => {
    const h = endpointHash('https://fcm.googleapis.com/fcm/send/abc');
    assert.equal(h, endpointHash('https://fcm.googleapis.com/fcm/send/abc'));
    assert.equal(h.length, 64);
    assert.ok(!h.includes('fcm'));
  });
  it('device labels from the user agent', () => {
    const android = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36';
    assert.equal(platformFromUserAgent(android), 'android');
    assert.equal(deviceLabelFromUserAgent(android), 'Chrome on Android');
    assert.equal(deviceLabelFromUserAgent('Mozilla/5.0 (Linux; Android 13; SM-A515F) SamsungBrowser/25.0 Chrome/121 Mobile Safari/537.36'), 'Samsung Internet on Android');
    assert.equal(platformFromUserAgent('curl/8'), 'other');
  });
});
