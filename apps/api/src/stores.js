// Wrap storage. A lookup serves the stored wrap when one exists and only calls GitHub when there is none.
// MongoDB keeps every wrap permanently (also the data for next year's comparisons). Without MONGODB_URI the API
// keeps wraps in a bounded in-process store (createMemoryStore in wrap/cache.js) instead.
import { MongoClient } from "mongodb";

// Logs once when MongoDB starts failing and once when it recovers, never per request.
function health(store, log) {
  let healthy = true;
  return {
    ok() { if (!healthy) { healthy = true; log({ event: "store_recovered", store }); } },
    fail(op, error) { if (healthy) { healthy = false; log({ event: "store_unavailable", store, op, error: error?.name ?? "Error" }); } },
  };
}

/**
 * One permanent record per username, year, view, and time zone ("slot"). Nothing is ever deleted.
 * While MongoDB is down, get() finds nothing and save() is skipped, so lookups fall back to GitHub instead of failing.
 */
export function createMongoStore({ db, clock = Date.now, retryMs = 30_000, log = () => {} }) {
  const wraps = db.collection("wraps");
  const status = health("mongodb", log);
  let downUntil = 0; // after a failure, skip MongoDB briefly instead of waiting on every request
  const attempt = async (op, work) => {
    if (clock() < downUntil) return null;
    try {
      const out = await work();
      status.ok();
      return out;
    } catch (error) {
      downUntil = clock() + retryMs;
      status.fail(op, error);
      return null;
    }
  };
  return {
    get: (slot) => attempt("get", async () => {
      const doc = await wraps.findOne({ _id: slot });
      return doc && { wrap: doc.wrap, complete: doc.complete, asOf: doc.asOf, scopeVersion: doc.scopeVersion, rulesVersion: doc.rulesVersion,
        updatedAt: doc.updatedAt.getTime() };
    }),
    save: (slot, entry, { userId, login, year, view, timeZone, scopeVersion, rulesVersion }) => attempt("save", () => {
      const now = new Date(clock());
      return wraps.updateOne({ _id: slot }, {
        $set: { userId, login, year, view, timeZone, asOf: entry.wrap.asOf, scopeVersion, rulesVersion, complete: entry.complete, wrap: entry.wrap, updatedAt: now },
        $setOnInsert: { createdAt: now },
      }, { upsert: true });
    }),
  };
}

/** Opens MongoDB when configured. The driver connects on first use and reconnects by itself after an outage. */
export function connectStores({ mongodbUri }) {
  const client = mongodbUri ? new MongoClient(mongodbUri, { serverSelectionTimeoutMS: 2000, appName: "wrap-api" }) : null;
  return { mongo: client?.db() ?? null, close: async () => { await client?.close().catch(() => {}); } };
}
