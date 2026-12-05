import { expect, it } from "vitest";
import { createMongoStore } from "../src/stores.js";

// Just the MongoDB calls the store uses.
function fakeMongo() {
  const docs = new Map();
  const db = {
    down: false,
    docs,
    collection: () => ({
      async findOne({ _id }) {
        if (db.down) throw Object.assign(new Error("no server"), { name: "MongoServerSelectionError" });
        return docs.get(_id) ?? null;
      },
      async updateOne({ _id }, { $set, $setOnInsert }) {
        if (db.down) throw Object.assign(new Error("no server"), { name: "MongoServerSelectionError" });
        docs.set(_id, { _id, ...(docs.get(_id) ?? $setOnInsert), ...$set });
      },
    }),
  };
  return db;
}

const meta = { userId: "U1", login: "Meera", year: 2026, view: "recap", timeZone: "UTC", scopeVersion: 9, rulesVersion: 22 };

it("stores one permanent record per slot with the wrap and its metadata", async () => {
  let now = 0;
  const db = fakeMongo();
  const store = createMongoStore({ db, clock: () => now });
  expect(await store.get("meera|2026|recap|UTC")).toBeNull();
  await store.save("meera|2026|recap|UTC", { wrap: { asOf: "2026-11-27", n: 1 }, complete: true }, meta);
  expect(await store.get("meera|2026|recap|UTC")).toEqual({ wrap: { asOf: "2026-11-27", n: 1 }, complete: true, asOf: "2026-11-27",
    scopeVersion: 9, rulesVersion: 22, updatedAt: 0 });
  now = 5000;
  await store.save("meera|2026|recap|UTC", { wrap: { asOf: "2026-11-28", n: 2 }, complete: false }, meta);
  expect(db.docs.get("meera|2026|recap|UTC")).toEqual({ _id: "meera|2026|recap|UTC", ...meta, asOf: "2026-11-28", complete: false,
    wrap: { asOf: "2026-11-28", n: 2 }, createdAt: new Date(0), updatedAt: new Date(5000) });
});

it("finds nothing and skips saving while MongoDB is down, then recovers after the retry pause", async () => {
  let now = 0;
  const db = fakeMongo();
  const events = [];
  const store = createMongoStore({ db, clock: () => now, retryMs: 1000, log: (e) => events.push(e.event) });
  await store.save("s", { wrap: { asOf: "2026-11-27" }, complete: true }, meta);
  db.down = true;
  expect(await store.get("s")).toBeNull();
  db.down = false;
  expect(await store.get("s")).toBeNull(); // inside the pause: no request waits on MongoDB
  now = 1000;
  expect(await store.get("s")).not.toBeNull();
  expect(events).toEqual(["store_unavailable", "store_recovered"]); // one log per outage, not per request
});
