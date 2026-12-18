// Phase 10: mobile app rules — translations, offline copies, emergency display, navigation.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { STRINGS, formatWhen, translate } from './i18n.js';
import { bottomTabs, emergencyMode, itemMode, localized, mobileLinkFor, pushSupport, urlBase64ToUint8Array } from './mobileMeta.js';
import { applyOutbox, createOfflineStore, memoryStorage } from './offlineStore.js';

describe('English and Telugu', () => {
  const placeholders = (s) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join(',');
  it('every English label has a Telugu label with the same placeholders', () => {
    for (const [key, en] of Object.entries(STRINGS.en)) {
      assert.ok(typeof STRINGS.te[key] === 'string' && STRINGS.te[key].length > 0, `missing te: ${key}`);
      assert.equal(placeholders(STRINGS.te[key]), placeholders(en), `placeholders differ: ${key}`);
    }
    for (const key of Object.keys(STRINGS.te)) assert.ok(key in STRINGS.en, `te-only key: ${key}`);
  });
  it('Telugu strings are in Telugu script', () => {
    const telugu = /[\u0C00-\u0C7F]/;
    const latinOnlyAllowed = new Set(['appName', 'navLed', 'showEnglish']);
    for (const [k, v] of Object.entries(STRINGS.te)) if (!latinOnlyAllowed.has(k)) assert.match(v, telugu, k);
  });
  it('translate fills placeholders and falls back to English, then the key', () => {
    assert.equal(translate('en', 'hello', { name: 'Asha' }), 'Hello, Asha');
    assert.equal(translate('te', 'hello', { name: 'Asha' }), 'నమస్తే, Asha');
    assert.equal(translate('xx', 'navHome'), 'Home');
    assert.equal(translate('te', 'no_such_key'), 'no_such_key');
  });
  it('dates in the college timezone, Telugu month names when supported', () => {
    const d = '2026-12-18T04:30:00Z'; // 10:00 IST
    assert.match(formatWhen(d, 'en'), /18 Dec/);
    assert.match(formatWhen(d, 'en'), /10:00/);
    assert.match(formatWhen(d, 'te'), /[\u0C00-\u0C7F]|Dec/);
    assert.equal(formatWhen(null), '');
    assert.equal(formatWhen('not a date'), '');
  });
});

describe('offline copies', () => {
  const mk = () => {
    let t = 1000;
    const storage = memoryStorage();
    return { storage, store: createOfflineStore(storage, { now: () => t }), tick: (ms) => (t += ms) };
  };
  it('feed copies are per user and per view, with their saved time', () => {
    const { store } = mk();
    store.saveFeed('u1', 'for_me', [{ _id: 'a' }, { _id: 'b' }]);
    assert.deepEqual(store.loadFeed('u1', 'for_me'), { cachedAt: 1000, items: [{ _id: 'a' }, { _id: 'b' }] });
    assert.equal(store.loadFeed('u2', 'for_me'), null);
    assert.equal(store.loadFeed('u1', 'all'), null);
  });
  it('live emergency alerts are never stored; the dashboard copy has no emergency section', () => {
    const { store } = mk();
    store.saveFeed('u1', 'x', [{ _id: 'a' }, { _id: 'alert', live: true }]);
    assert.deepEqual(store.loadFeed('u1', 'x').items.map((i) => i._id), ['a']);
    store.saveDashboard('u1', { counts: { saved: 1 }, emergencies: [{ title: 'Fire' }], latest: [] });
    const dash = store.loadDashboard('u1');
    assert.equal('emergencies' in dash.data, false);
    assert.deepEqual(dash.data.counts, { saved: 1 });
  });
  it('details: newest 60 kept, delivery status not stored', () => {
    const { store, storage } = mk();
    for (let i = 0; i < 65; i += 1) store.saveDetail('u1', { _id: `a${i}`, title: `T${i}`, delivery: { screens: [] } });
    assert.equal(store.loadDetail('u1', 'a0'), null, 'oldest dropped');
    assert.equal(store.loadDetail('u1', 'a64').item.title, 'T64');
    assert.equal(store.loadDetail('u1', 'a64').item.delivery, undefined);
    assert.ok(storage.length <= 62);
  });
  it('outbox: latest change per announcement wins; acknowledged changes leave', () => {
    const { store, tick } = mk();
    store.queueChange('u1', { id: 'a', read: true });
    tick(10);
    store.queueChange('u1', { id: 'a', saved: true });
    store.queueChange('u1', { id: 'b', saved: false });
    const box = store.outbox('u1');
    assert.equal(box.length, 2);
    assert.deepEqual({ read: box.find((c) => c.id === 'a').read, saved: box.find((c) => c.id === 'a').saved }, { read: true, saved: true });
    store.ackChanges('u1', ['a']);
    assert.deepEqual(store.outbox('u1').map((c) => c.id), ['b']);
  });
  it('sign-out removes only that user\'s data', () => {
    const { store, storage } = mk();
    store.saveFeed('u1', 'x', [{ _id: 'a' }]);
    store.saveDetail('u1', { _id: 'a' });
    store.queueChange('u1', { id: 'a', read: true });
    store.saveFeed('u2', 'x', [{ _id: 'b' }]);
    storage.setItem('unrelated', '1');
    assert.equal(store.clearUser('u1') >= 4, true);
    assert.equal(store.loadFeed('u1', 'x'), null);
    assert.deepEqual(store.outbox('u1'), []);
    assert.ok(store.loadFeed('u2', 'x'));
    assert.equal(storage.getItem('unrelated'), '1');
  });
  it('a full storage never breaks the app', () => {
    const full = { ...memoryStorage(), setItem: () => { throw new Error('QuotaExceededError'); }, getItem: () => null, length: 0, key: () => null, removeItem: () => {} };
    const store = createOfflineStore(full);
    assert.doesNotThrow(() => store.saveFeed('u1', 'x', [{ _id: 'a' }]));
    assert.equal(store.loadFeed('u1', 'x'), null);
  });
  it('offline changes show on top of a list', () => {
    const items = [{ _id: 'a', isRead: false, isSaved: false }, { _id: 'b', isRead: true, isSaved: true }];
    assert.deepEqual(applyOutbox(items, [{ id: 'a', saved: true }, { id: 'b', read: false }]), [
      { _id: 'a', isRead: false, isSaved: true },
      { _id: 'b', isRead: false, isSaved: true },
    ]);
  });
});

describe('emergency display (stale copies are never shown as live)', () => {
  const now = Date.parse('2026-12-18T10:00:00Z');
  it('live only when fetched from the server just now while online', () => {
    assert.equal(emergencyMode({ online: true, fromNetwork: true, servedAt: '2026-12-18T09:59:30Z', now }), 'live');
    assert.equal(emergencyMode({ online: false, fromNetwork: true, servedAt: '2026-12-18T09:59:30Z', now }), 'unknown');
    assert.equal(emergencyMode({ online: true, fromNetwork: false, servedAt: '2026-12-18T09:59:30Z', now }), 'unknown');
    assert.equal(emergencyMode({ online: true, fromNetwork: true, servedAt: '2026-12-18T09:50:00Z', now }), 'unknown', '10 minutes old');
    assert.equal(emergencyMode({ online: true, fromNetwork: true, servedAt: null, now }), 'unknown');
  });
  it('a saved copy of an emergency notice is shown muted with a warning', () => {
    assert.equal(itemMode({ category: 'emergency' }), 'emergency');
    assert.equal(itemMode({ isEmergency: true }, { fromCache: true }), 'emergency_cached');
    assert.equal(itemMode({ category: 'holidays' }, { fromCache: true }), 'normal');
  });
});

describe('navigation and helpers', () => {
  const can = (perms) => (p) => perms.includes(p);
  const keys = (perms) => bottomTabs(can(perms)).map((t) => t.key);
  it('bottom tabs per role (five at most)', () => {
    assert.deepEqual(keys(['announcements:read_published']), ['home', 'feed', 'saved', 'alerts', 'me']); // student / viewer
    assert.deepEqual(keys(['announcements:create']), ['home', 'feed', 'manage', 'alerts', 'me']); // staff / HOD
    assert.deepEqual(keys(['announcements:approve', 'screens:monitor']), ['home', 'feed', 'approvals', 'alerts', 'me']); // principal
    assert.deepEqual(keys(['screens:monitor', 'announcements:publish']), ['home', 'feed', 'led', 'alerts', 'me']); // operator
    for (const p of [[], ['announcements:create', 'announcements:approve', 'screens:monitor']]) assert.ok(keys(p).length <= 5);
  });
  it('notification links open mobile screens and never other sites', () => {
    assert.equal(mobileLinkFor('/announcements/65a1b2c3d4e5f6a7b8c9d0e1'), '/m/announcements/65a1b2c3d4e5f6a7b8c9d0e1');
    assert.equal(mobileLinkFor('/approvals/65a1b2c3d4e5f6a7b8c9d0e1'), '/m/approvals?focus=65a1b2c3d4e5f6a7b8c9d0e1');
    assert.equal(mobileLinkFor('/led?job=1'), '/m/led');
    assert.equal(mobileLinkFor('/m/settings'), '/m/settings');
    assert.equal(mobileLinkFor('/emergency/abc'), '/emergency/abc');
    for (const bad of ['https://evil.example', '//evil.example', 'javascript:alert(1)', null]) assert.equal(mobileLinkFor(bad), '/m/notifications', String(bad));
  });
  it('Telugu version used when present', () => {
    const item = { title: 'Exam', summary: 'From Monday', te: { title: 'పరీక్ష', summary: 'సోమవారం నుండి' } };
    assert.deepEqual(localized(item, 'te'), { title: 'పరీక్ష', summary: 'సోమవారం నుండి', isTranslated: true });
    assert.equal(localized(item, 'en').title, 'Exam');
    assert.equal(localized({ title: 'Only English', summary: 's' }, 'te').title, 'Only English');
  });
  it('VAPID key conversion and push support detection', () => {
    const key = Buffer.concat([Buffer.from([4]), Buffer.alloc(64, 1)]).toString('base64url');
    const bytes = urlBase64ToUint8Array(key);
    assert.equal(bytes.length, 65);
    assert.equal(bytes[0], 4);
    const win = (extra = {}) => ({ isSecureContext: true, navigator: { serviceWorker: {} }, PushManager: function PM() {}, Notification: { permission: 'default' }, ...extra });
    assert.equal(pushSupport(win()), 'supported');
    assert.equal(pushSupport(win({ Notification: { permission: 'denied' } })), 'blocked');
    assert.equal(pushSupport(win({ isSecureContext: false })), 'unsupported');
    assert.equal(pushSupport({ navigator: {} }), 'unsupported');
    assert.equal(pushSupport(undefined), 'unsupported');
  });
});
