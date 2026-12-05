// Runs only against a real MongoDB: `pnpm db:up`, then `pnpm test:stores` (see README).
// It drops the database it is given, so it refuses any database whose name does not end in "test".
import { once } from "node:events";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createFakeGithub, demoDateFor } from "../../../tests/e2e/fake-github.js";
import { createApp } from "../src/app.js";
import { GITHUB_LIMITS, STORE_LIMITS } from "../src/config.js";
import { connectStores } from "../src/stores.js";

const mongodbUri = process.env.TEST_MONGODB_URI;
const username = "meera-desktop";
const date = demoDateFor(username);
const lookup = `?username=${username}&view=recap&tz=UTC`;

describe.skipIf(!mongodbUri)("with a real MongoDB", () => {
  let stores;
  const servers = [];

  async function serve(mongo = stores.mongo) {
    const fake = createFakeGithub(undefined, date);
    const calls = { github: 0 };
    const config = { frontendOrigins: ["http://localhost:3000"], githubToken: "test-token", releasedYears: [2026], github: GITHUB_LIMITS, store: STORE_LIMITS,
      throttle: { perIpPerMinute: 1000, globalPerMinute: 1000 } };
    const server = createApp({ config, clock: () => new Date(date), log: () => {}, mongo,
      fetch: (url, init) => { calls.github++; return fake.fetch(url, init); } }).listen(0, "127.0.0.1");
    await once(server, "listening");
    servers.push(server);
    const get = async (query) => {
      const res = await fetch(`http://127.0.0.1:${server.address().port}/api/wrap${query}`);
      return { status: res.status, body: await res.json() };
    };
    return { get, calls };
  }

  beforeAll(async () => {
    stores = connectStores({ mongodbUri });
    if (!stores.mongo.databaseName.endsWith("test")) throw new Error("Use a MongoDB database whose name ends in 'test', e.g. /wrap_test");
    await stores.mongo.dropDatabase();
  });
  afterAll(async () => {
    for (const server of servers) server.close();
    await stores.mongo.dropDatabase();
    await stores.close();
  });

  it("fetches from GitHub once, stores the wrap, and serves it from MongoDB after an API restart", async () => {
    const first = await serve();
    const original = await first.get(lookup);
    expect(original.status).toBe(200);
    expect(original.body.archetypes.main.title).toBe("Refactor Addict");
    expect(first.calls.github).toBeGreaterThan(0);

    const calls = first.calls.github;
    expect(await first.get(lookup)).toEqual(original);
    expect(first.calls.github).toBe(calls);

    const restarted = await serve(); // a new process with nothing in memory
    expect(await restarted.get(lookup)).toEqual(original);
    expect(restarted.calls.github).toBe(0);
  });

  it("keeps a permanent record with the wrap and its metadata and no expiry index", async () => {
    const wraps = stores.mongo.collection("wraps");
    const record = await wraps.findOne({ _id: `${username}|2026|recap|UTC` });
    expect(record).toMatchObject({ userId: `U_${username}`, login: username, year: 2026, view: "recap", timeZone: "UTC",
      complete: true, asOf: "2026-11-27", wrap: { username, year: 2026 } });
    expect(record.createdAt).toBeInstanceOf(Date);
    expect((await wraps.indexes()).map(({ name }) => name)).toEqual(["_id_"]);
  });

  it("keeps serving wraps from GitHub while MongoDB is unreachable", async () => {
    const down = connectStores({ mongodbUri: "mongodb://127.0.0.1:27099/wrap_test" });
    try {
      const api = await serve(down.mongo);
      const started = Date.now();
      expect((await api.get(lookup)).status).toBe(200);
      expect((await api.get(lookup)).status).toBe(200);
      expect(Date.now() - started).toBeLessThan(8000); // after the first failure MongoDB is skipped, not waited on
    } finally {
      await down.close();
    }
  }, 20_000);
});
