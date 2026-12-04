import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it } from "vitest";
import { validateError, validateWrap } from "@wrap/contracts";
import { createApp } from "../src/app.js";
import { CACHE_LIMITS, GITHUB_LIMITS, THROTTLE_LIMITS } from "../src/config.js";
import { createCache, createLimiter } from "../src/wrap/cache.js";

const sample = (n) => JSON.parse(readFileSync(new URL(`./fixtures/github/${n}.json`, import.meta.url), "utf8"));
const json = (b, init) => new Response(JSON.stringify(b), init);

// A fake GitHub for one user (meera-builds): two commits in her own repo, nothing else.
function fakeGithub(over = {}) {
  const w = { graphql: () => json({ data: sample("profile") }), search: () => json({ items: [] }),
    commits: () => json([
      { sha: "a1", author: { node_id: "U_meera" }, commit: { message: "Add map", author: { date: "2026-07-12T10:00:00Z" } } },
      { sha: "b2", author: { node_id: "U_meera" }, commit: { message: "Add search", author: { date: "2026-08-20T10:00:00Z" } } }]),
    repos: () => json(sample("owned-repos")), gate: null, calls: [], ...over };
  w.fetch = async (url) => {
    const u = new URL(url);
    w.calls.push(u.pathname);
    if (u.pathname === "/graphql") { if (w.gate) await w.gate; return w.graphql(); }
    if (u.pathname === "/search/issues") return w.search();
    if (u.pathname.endsWith("/commits")) return w.commits();
    if (u.pathname.endsWith("/repos")) return w.repos();
    return new Response("", { status: 404 });
  };
  return w;
}

const servers = [];
afterEach(async () => { while (servers.length) await new Promise((r) => servers.pop().close(r)); });

async function start({ world = fakeGithub(), config = {}, now = "2026-11-28T12:00:00Z", profileStats } = {}) {
  const time = { t: Date.parse(now) };
  const cfg = { frontendOrigins: ["https://wrap.example"], githubToken: "t", releasedYears: [2026], github: { ...GITHUB_LIMITS }, cache: { ...CACHE_LIMITS },
    throttle: { ...THROTTLE_LIMITS }, ...config };
  const logs = [];
  const app = createApp({ config: cfg, clock: () => new Date(time.t), fetch: world.fetch, log: (e) => logs.push(e), profileStats });
  const server = await new Promise((r) => { const s = app.listen(0, () => r(s)); });
  servers.push(server);
  const base = `http://127.0.0.1:${server.address().port}`;
  const get = async (search, init) => { const res = await fetch(`${base}/api/wrap${search}`, init); return { res, body: await res.json().catch(() => null) }; };
  return { get, world, time, cfg, logs, base };
}
const okWrap = ({ res, body }) => { expect(res.status).toBe(200); expect(validateWrap(body)).toEqual({ ok: true, errors: [] }); return body; };
const okErr = ({ res, body }, status, code) => { expect(res.status).toBe(status); expect(validateError(body).errors).toEqual([]); expect(body.error.code).toBe(code); return body.error; };

describe("profile stats", () => {
  it("records verified identities on successful lookups including cache hits, and publishes aggregate counts only", async () => {
    const records = new Map();
    const profileStats = {
      record: async (id, username, firstSeenAt) => {
        if (!records.has(id)) records.set(id, { username, firstSeenAt });
      },
      totals: async () => ({ total: records.size, today: records.size, last7Days: records.size, last30Days: records.size, records: [...records] }),
    };
    const { base, get, time, logs } = await start({ profileStats });
    okErr(await get("?username=!"), 400, "INVALID_USERNAME");
    expect(records.size).toBe(0);
    expect((await get("?username=Meera-Builds", { method: "HEAD" })).res.status).toBe(200);
    expect(records.size).toBe(0);
    okWrap(await get("?username=Meera-Builds"));
    time.t += 1000;
    okWrap(await get("?username=%40meera-builds"));
    expect(logs.at(-1).cache).toBe("hit");
    expect([...records]).toEqual([["U_meera", { username: "meera-builds", firstSeenAt: new Date(time.t - 1000) }]]);
    const stats = await fetch(base + "/api/stats");
    expect(stats.headers.get("cache-control")).toBe("no-store");
    expect(await stats.json()).toEqual({ total: 1, today: 1, last7Days: 1, last30Days: 1 });
  });

  it("tries recording again on a cached lookup when MongoDB was unavailable", async () => {
    let attempts = 0;
    const profileStats = {
      record: async () => { if (++attempts === 1) throw new Error("database unavailable"); },
      totals: async () => { throw new Error("database unavailable"); },
    };
    const { base, get, logs } = await start({ profileStats });
    okWrap(await get("?username=meera-builds"));
    expect(logs).toContainEqual({ event: "profile_stats_unavailable", operation: "record" });
    okWrap(await get("?username=meera-builds"));
    expect(attempts).toBe(2);
    const stats = await fetch(base + "/api/stats");
    expect(stats.status).toBe(503);
    expect(stats.headers.get("cache-control")).toBe("no-store");
  });

  it("waits for the first profile write before serving the wrap and returns the updated stats without caching", async () => {
    const writeStarted = Promise.withResolvers();
    const finishWrite = Promise.withResolvers();
    let total = 0;
    const { base, get } = await start({ profileStats: {
      record: async () => { writeStarted.resolve(); await finishWrite.promise; total++; },
      totals: async () => ({ total, today: total, last7Days: total, last30Days: total }),
    } });
    const stats = async () => (await fetch(base + "/api/stats")).json();
    expect((await stats()).total).toBe(0);
    const result = get("?username=meera-builds");
    await writeStarted.promise;
    try {
      expect(await Promise.race([result.then(() => "response"), stats().then((data) => data.total)])).toBe(0);
    } finally {
      finishWrite.resolve();
    }
    okWrap(await result);
    expect((await stats()).total).toBe(1);
  });

  it.each([
    ["vercel", { "x-vercel-ip-country": "FR", "x-vercel-ip-city": "%C3%89vry", "x-vercel-ip-latitude": "48.63", "x-vercel-ip-longitude": "2.45" },
      { country: "FR", city: "Évry", latitude: 48.6, longitude: 2.5 }],
    ["cloudflare", { "cf-ipcountry": "GH", "cf-ipcity": "Accra", "cf-iplatitude": "5.55", "cf-iplongitude": "-0.2", "x-vercel-ip-country": "FR" },
      { country: "GH", city: "Accra", latitude: 5.6, longitude: -0.2 }],
    ["cloudflare", { "cf-ipcountry": "IN", "cf-ipcity": "Kolkata", "cf-iplatitude": "93", "cf-iplongitude": "88.36" },
      { country: "IN", city: "Kolkata" }],
    ["cloudflare", { "cf-ipcountry": "IN", "cf-ipcity": "%" }, { country: "IN" }],
    ["cloudflare", { "cf-ipcountry": "XX", "cf-ipcity": "Kolkata" }, undefined],
    ["none", { "cf-ipcountry": "IN", "cf-ipcity": "Kolkata" }, undefined],
  ])("records a bounded first-lookup location using %s headers", async (geoProvider, headers, location) => {
    const records = [];
    const { get } = await start({ config: { geoProvider }, profileStats: { record: async (...args) => records.push(args) } });
    const body = okWrap(await get("?username=meera-builds", { headers }));
    expect(body).not.toHaveProperty("location");
    expect(records).toEqual([["U_meera", "meera-builds", expect.any(Date), location]]);
  });
});

describe("outcomes", () => {
  it("200 complete: a builder wrap that validates against the contract", async () => {
    const { get } = await start();
    const wrap = okWrap(await get("?username=Meera-Builds"));
    expect(wrap).toMatchObject({ username: "meera-builds", year: 2026, releasedYears: [2026], asOf: "2026-11-27", route: "builder", defaultCardId: "wait-i-made-that" });
    expect(wrap.coverage.state).toBe("complete");
    expect(JSON.stringify(wrap)).not.toMatch(/ruleId|evidence|ghp_|token/);
  });

  it("200 partial: a failed source keeps other positives and is flagged partial", async () => {
    const { get } = await start({ world: fakeGithub({ search: () => new Response("", { status: 500 }) }) });
    const wrap = okWrap(await get("?username=meera-builds"));
    expect(wrap.coverage.state).toBe("partial");
    expect(wrap.defaultCardId).toBe("wait-i-made-that");
  });

  it("a failed commit and search lookup still shows verified repo creation with partial coverage", async () => {
    const world = fakeGithub({ search: () => new Response("", { status: 500 }), commits: () => new Response("", { status: 500 }) });
    const wrap = okWrap(await (await start({ world })).get("?username=meera-builds"));
    expect(wrap.coverage.state).toBe("partial");
    expect(wrap.defaultCardId).toBe("highlight-reel");
    expect(wrap.receipts).toHaveLength(1);
  });

  it("400s: invalid input and unavailable year make no upstream call; organization handle names the field", async () => {
    const { get, world } = await start();
    expect(okErr(await get("?username=a%20b"), 400, "INVALID_USERNAME").field).toBe("username");
    expect(okErr(await get("?username=a&year=2027"), 400, "YEAR_UNAVAILABLE").field).toBe("year");
    expect(world.calls).toHaveLength(0);
    world.graphql = () => json({ data: { repositoryOwner: { __typename: "Organization", id: "O", login: "acme", url: "u" } } });
    expect(okErr(await get("?username=acme"), 400, "ORGANIZATION_HANDLE").field).toBe("username");
  });

  it("404 for a confirmed missing user", async () => {
    const { get } = await start({ world: fakeGithub({ graphql: () => json({ data: { repositoryOwner: null } }) }) });
    expect(okErr(await get("?username=ghost"), 404, "USER_NOT_FOUND").field).toBe("username");
  });

  it("400 for a year before the account existed", async () => {
    const p = sample("profile");
    p.repositoryOwner.createdAt = "2026-02-01T00:00:00Z";
    const { get } = await start({ world: fakeGithub({ graphql: () => json({ data: p }) }), config: { releasedYears: [2025, 2026] } });
    expect(okErr(await get("?username=meera-builds&year=2025"), 400, "YEAR_BEFORE_ACCOUNT").field).toBe("year");
  });

  it("the empty January 1 window explains that the year just started", async () => {
    const p = sample("profile");
    p.repositoryOwner.createdAt = "2020-01-01T00:00:00Z";
    const { get } = await start({ world: fakeGithub({ graphql: () => json({ data: p }) }), now: "2026-01-01T08:00:00Z" });
    const wrap = okWrap(await get("?username=meera-builds"));
    expect(wrap.scenes[0].text).toMatch(/just started/);
  });

  it("429 from the app's own limit comes before any upstream work and carries a retry time", async () => {
    const tight = await start({ config: { throttle: { perIpPerMinute: 2, globalPerMinute: 100 } } });
    await tight.get("?username=meera-builds");
    await tight.get("?username=meera-builds");
    const before = tight.world.calls.length;
    const third = await tight.get("?username=meera-builds");
    const e = okErr(third, 429, "RATE_LIMITED");
    expect(e.retryAt).toBeTruthy();
    expect(third.res.headers.get("retry-after")).toBeTruthy();
    expect(tight.world.calls).toHaveLength(before);
  });

  it("503 when GitHub rejects credentials or the quota is exhausted, with the retry time", async () => {
    const auth = await start({ world: fakeGithub({ graphql: () => new Response("", { status: 401 }) }) });
    okErr(await auth.get("?username=meera-builds"), 503, "UPSTREAM_UNAVAILABLE");
    const limited = await start({ world: fakeGithub({ graphql: () => new Response("", { status: 429, headers: { "retry-after": "90" } }) }), now: "2026-11-28T12:00:00Z" });
    const r = await limited.get("?username=meera-builds");
    expect(okErr(r, 503, "UPSTREAM_UNAVAILABLE").retryAt).toBe("2026-11-28T12:01:30.000Z");
    expect(r.res.headers.get("retry-after")).toBeTruthy();
  });
});

describe("CORS", () => {
  it("allows the configured origin and not others", async () => {
    const { get, base } = await start();
    expect((await get("?username=meera-builds", { headers: { origin: "https://wrap.example" } })).res.headers.get("access-control-allow-origin")).toBe("https://wrap.example");
    expect((await get("?username=meera-builds", { headers: { origin: "https://evil.example" } })).res.headers.get("access-control-allow-origin")).toBeNull();
    const pre = await fetch(`${base}/api/wrap`, { method: "OPTIONS", headers: { origin: "https://wrap.example" } });
    expect(pre.status).toBe(204);
  });
});

describe("cache and budget", () => {
  it("two concurrent identical misses share one collection", async () => {
    let release;
    const gate = new Promise((r) => { release = r; });
    const world = fakeGithub({ gate });
    const { get } = await start({ world });
    const both = Promise.all([get("?username=meera-builds"), get("?username=Meera-Builds")]);
    await new Promise((r) => setTimeout(r, 30));
    release();
    const [a, b] = await both;
    okWrap(a); okWrap(b);
    expect(world.calls.filter((p) => p === "/graphql")).toHaveLength(1);
  });

  it("a hit avoids recollection and still reports current released years", async () => {
    const { get, world, cfg } = await start({ config: { releasedYears: [2026] } });
    okWrap(await get("?username=meera-builds"));
    const calls = world.calls.length;
    cfg.releasedYears = [2025, 2026];
    const hit = okWrap(await get("?username=meera-builds"));
    expect(world.calls).toHaveLength(calls);
    expect(hit.releasedYears).toEqual([2025, 2026]);
  });

  it("a viewing-month change refreshes seasonal copy even when the recap window is closed", async () => {
    const world = fakeGithub({ commits: () => json([
      { sha: "oct", author: { node_id: "U_meera" }, commit: { message: "Ship search", author: { date: "2026-10-12T10:00:00Z" } } },
    ]) });
    const { get, time } = await start({ world, now: "2027-10-31T23:59:00Z" });
    const first = okWrap(await get("?username=meera-builds"));
    time.t += 120_000;
    const second = okWrap(await get("?username=meera-builds"));
    expect(first.scenes[0].text).toBe("Your 2026 on GitHub.");
    expect(second.scenes[0]).toMatchObject({ text: "Your October.", caption: "Observed in October 2026: 1 public commit." });
    expect(second.asOf).toBe(first.asOf);
  });

  it("after expiry a failed refresh serves the last good result, then a retry succeeds", async () => {
    const { get, world, time, logs } = await start();
    const first = okWrap(await get("?username=meera-builds"));
    time.t += CACHE_LIMITS.ttlMs + 1000;
    const good = world.graphql;
    world.graphql = () => new Response("", { status: 500 });
    const stale = okWrap(await get("?username=meera-builds"));
    expect(stale).toEqual(first);
    expect(logs.at(-1)).toMatchObject({ cache: "stale" });
    world.graphql = good;
    const fresh = okWrap(await get("?username=meera-builds"));
    expect(logs.at(-1)).toMatchObject({ cache: "miss", complete: true });
    expect(fresh.coverage.state).toBe("complete");
  });

  it("an incomplete refresh never replaces a complete entry", async () => {
    const { get, world, time } = await start();
    okWrap(await get("?username=meera-builds"));
    time.t += CACHE_LIMITS.ttlMs + 1000;
    world.search = () => new Response("", { status: 500 });
    const out = okWrap(await get("?username=meera-builds"));
    expect(out.coverage.state).toBe("complete");
  });

  it("logs cache outcome, duration, call count and coverage reasons without usernames", async () => {
    const { get, logs } = await start({ world: fakeGithub({ search: () => new Response("", { status: 500 }) }) });
    await get("?username=meera-builds");
    expect(logs.at(-1)).toMatchObject({ event: "wrap", cache: "miss", complete: false });
    expect(logs.at(-1).upstreamCalls).toBeGreaterThan(0);
    expect(JSON.stringify(logs)).not.toMatch(/meera/);
  });

  it("the cache and limiter stay bounded", () => {
    const cache = createCache({ max: 2 });
    for (const k of ["a", "b", "c"]) cache.set(k, k, 1000);
    expect(cache.size()).toBe(2);
    expect(cache.get("a")).toBeNull();
    let t = 0;
    const lim = createLimiter({ limit: 1, windowMs: 100, maxKeys: 2, clock: () => t });
    lim.hit("x"); lim.hit("y"); t = 500; lim.hit("z");
    expect(lim.hit("z").ok).toBe(false);
    expect(lim.hit("x").ok).toBe(true);
  });
});
