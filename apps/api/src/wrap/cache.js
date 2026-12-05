// The wrap store when MongoDB is not configured (tests, local runs without Docker): same get/save records as the
// MongoDB store, kept in process and bounded, so the least recently used wrap goes first.
export function createMemoryStore({ max, clock = Date.now }) {
  const wraps = new Map();
  const put = (slot, entry) => {
    wraps.delete(slot);
    wraps.set(slot, entry);
    while (wraps.size > max) wraps.delete(wraps.keys().next().value);
  };
  return {
    get(slot) {
      const entry = wraps.get(slot) ?? null;
      if (entry) put(slot, entry);
      return entry;
    },
    save: (slot, entry, { scopeVersion, rulesVersion }) => put(slot, { ...entry, asOf: entry.wrap.asOf, scopeVersion, rulesVersion, updatedAt: clock() }),
    size: () => wraps.size,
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
