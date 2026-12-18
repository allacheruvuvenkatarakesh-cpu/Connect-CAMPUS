/**
 * Phase 10: offline copies of announcements the user already loaded, and an outbox of read/saved
 * changes made while offline.
 *
 * Rules:
 *  - Only published announcement data the user was allowed to see is stored (it is shown on campus
 *    screens anyway). NO tokens, passwords, push subscriptions or notification text are stored.
 *  - Emergency alerts are NEVER stored: whether an emergency is live can only come from the server.
 *  - Everything is per user and removed on sign-out (clearUser).
 *  - Every copy keeps `cachedAt` so the app can say how old it is.
 * Storage is injected so this module can be unit-tested without a browser.
 */

const PREFIX = 'cc.m.';
const MAX_FEED_ITEMS = 100;
const MAX_DETAILS = 60;

export function browserStorage() {
  try {
    const s = window.localStorage;
    const probe = `${PREFIX}probe`;
    s.setItem(probe, '1');
    s.removeItem(probe);
    return s;
  } catch {
    return memoryStorage(); // private mode / storage disabled: keep working, just not across restarts
  }
}

export function memoryStorage() {
  const m = new Map();
  return {
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => m.set(k, String(v)),
    removeItem: (k) => m.delete(k),
    key: (i) => [...m.keys()][i] ?? null,
    get length() {
      return m.size;
    },
  };
}

export function createOfflineStore(storage = memoryStorage(), { now = () => Date.now() } = {}) {
  const key = (userId, name) => `${PREFIX}${userId}.${name}`;
  const read = (k) => {
    try {
      const v = storage.getItem(k);
      return v ? JSON.parse(v) : null;
    } catch {
      return null;
    }
  };
  const write = (k, v) => {
    try {
      storage.setItem(k, JSON.stringify(v));
      return true;
    } catch {
      return false; // quota exceeded: the app still works online
    }
  };
  const notEmergencyAlert = (x) => !x?.live; // live alerts from the dashboard are never stored

  return {
    saveFeed(userId, scopeKey, items) {
      if (!userId) return;
      write(key(userId, `feed.${scopeKey}`), { cachedAt: now(), items: (items || []).filter(notEmergencyAlert).slice(0, MAX_FEED_ITEMS) });
    },
    loadFeed(userId, scopeKey) {
      return userId ? read(key(userId, `feed.${scopeKey}`)) : null;
    },

    saveDetail(userId, item) {
      if (!userId || !item?._id) return;
      write(key(userId, `a.${item._id}`), { cachedAt: now(), item: { ...item, delivery: undefined } });
      const idx = (read(key(userId, 'a.index')) || []).filter((id) => id !== item._id);
      idx.unshift(item._id);
      for (const old of idx.slice(MAX_DETAILS)) storage.removeItem(key(userId, `a.${old}`));
      write(key(userId, 'a.index'), idx.slice(0, MAX_DETAILS));
    },
    loadDetail(userId, id) {
      return userId ? read(key(userId, `a.${id}`)) : null;
    },

    /** Dashboard without its emergency section (emergencies must always be checked live). */
    saveDashboard(userId, dash) {
      if (!userId || !dash) return;
      const { emergencies: _ignored, ...rest } = dash;
      write(key(userId, 'dashboard'), { cachedAt: now(), data: rest });
    },
    loadDashboard(userId) {
      return userId ? read(key(userId, 'dashboard')) : null;
    },

    /** Offline read/saved changes; the latest change per announcement wins. */
    queueChange(userId, change) {
      if (!userId || !change?.id) return [];
      const current = read(key(userId, 'outbox')) || [];
      const prev = current.find((c) => c.id === change.id) || {};
      const list = current.filter((c) => c.id !== change.id);
      list.push({ ...prev, ...change, at: new Date(now()).toISOString() });
      write(key(userId, 'outbox'), list.slice(-100));
      return list;
    },
    outbox(userId) {
      return (userId && read(key(userId, 'outbox'))) || [];
    },
    /** Remove the changes the server accepted (or refused permanently). */
    ackChanges(userId, ids) {
      const set = new Set(ids);
      write(key(userId, 'outbox'), this.outbox(userId).filter((c) => !set.has(c.id)));
    },

    clearUser(userId) {
      const prefix = key(userId, '');
      const doomed = [];
      for (let i = 0; i < storage.length; i += 1) {
        const k = storage.key(i);
        if (k && k.startsWith(prefix)) doomed.push(k);
      }
      for (const k of doomed) storage.removeItem(k);
      return doomed.length;
    },
  };
}

/** Show offline changes on top of a (cached or live) list. */
export function applyOutbox(items, outbox) {
  if (!outbox?.length) return items;
  const byId = new Map(outbox.map((c) => [c.id, c]));
  return items.map((it) => {
    const c = byId.get(it._id);
    if (!c) return it;
    return { ...it, ...(c.read !== undefined ? { isRead: c.read } : {}), ...(c.saved !== undefined ? { isSaved: c.saved } : {}) };
  });
}
