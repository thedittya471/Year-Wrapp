// Bounded in-memory LRU with expiry. Expired entries stay readable (stale) until evicted,
// so a failed refresh can still serve the last good result.
export function createCache({ max, clock = Date.now }) {
  const entries = new Map();
  const aliases = new Map(); // lowercase login -> canonical user ID
  const put = (map, key, value) => {
    map.delete(key);
    map.set(key, value);
    while (map.size > max) map.delete(map.keys().next().value);
  };
  return {
    get(key) {
      const e = entries.get(key);
      if (!e) return null;
      put(entries, key, e);
      return { value: e.value, stale: clock() >= e.expiresAt };
    },
    set: (key, value, ttlMs) => put(entries, key, { value, expiresAt: clock() + ttlMs }),
    userId(login, { allowStale = false } = {}) {
      const a = aliases.get(login);
      return a && (allowStale || clock() < a.expiresAt) ? a.id : null;
    },
    setUserId: (login, id, ttlMs) => put(aliases, login, { id, expiresAt: clock() + ttlMs }),
    size: () => entries.size,
  };
}

/** Fixed-window limiter. hit() -> { ok, retryAt }. Bounded: expired windows are purged when full. */
export function createLimiter({ limit, windowMs = 60_000, maxKeys = 10_000, clock = Date.now }) {
  const windows = new Map();
  return {
    hit(key) {
      const now = clock();
      if (windows.size >= maxKeys) for (const [k, w] of windows) if (now >= w.start + windowMs) windows.delete(k);
      let w = windows.get(key);
      if (!w || now >= w.start + windowMs) windows.set(key, (w = { start: now, count: 0 }));
      w.count++;
      return w.count <= limit ? { ok: true } : { ok: false, retryAt: new Date(w.start + windowMs).toISOString() };
    },
  };
}
