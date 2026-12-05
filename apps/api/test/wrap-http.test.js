import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it } from "vitest";
import { validateError, validateWrap } from "@wrap/contracts";
import { createApp } from "../src/app.js";
import { GITHUB_LIMITS, STORE_LIMITS, THROTTLE_LIMITS } from "../src/config.js";
import { createLimiter, createMemoryStore } from "../src/wrap/cache.js";

const sample = (n) => JSON.parse(readFileSync(new URL(`./fixtures/github/${n}.json`, import.meta.url), "utf8"));
const json = (b, init) => new Response(JSON.stringify(b), init);

// A fake GitHub for one user (meera-builds): two commits in her own repo, nothing else.
function fakeGithub(over = {}) {
  const w = { graphql: () => json({ data: sample("profile") }), search: () => json({ items: [] }),
    commits: () => json([
      { sha: "a1", author: { node_id: "U_meera" }, commit: { message: "Add map", author: { date: "2026-07-12T10:00:00Z" } } },
      { sha: "b2", author: { node_id: "U_meera" }, commit: { message: "Add search", author: { date: "2026-08-20T10:00:00Z" } } }]),
    repos: () => json(sample("owned-repos")), gate: null, calls: [], queries: [], ...over };
  w.fetch = async (url, init) => {
    const u = new URL(url);
    w.calls.push(u.pathname);
    if (u.pathname === "/graphql") {
      const { query } = JSON.parse(init.body);
      w.queries.push(query);
      if (query.includes("query WrapMerges")) {
        return json({ data: { authored: { issueCount: 0 }, merges: { issueCount: 0, nodes: [], pageInfo: { hasNextPage: false } } } });
      }
      if (w.gate) await w.gate;
      return w.graphql();
    }
    if (u.pathname === "/search/issues") return w.search();
    if (u.pathname.endsWith("/commits")) return w.commits();
    if (u.pathname.endsWith("/repos")) return w.repos();
    return new Response("", { status: 404 });
  };
  return w;
}

const servers = [];
afterEach(async () => { while (servers.length) await new Promise((r) => servers.pop().close(r)); });

async function start({ world = fakeGithub(), config = {}, now = "2026-11-28T12:00:00Z" } = {}) {
  const time = { t: Date.parse(now) };
  const cfg = { frontendOrigins: ["https://wrap.example"], githubToken: "t", releasedYears: [2026], github: { ...GITHUB_LIMITS }, store: { ...STORE_LIMITS },
    throttle: { ...THROTTLE_LIMITS }, ...config };
  const logs = [];
  const app = createApp({ config: cfg, clock: () => new Date(time.t), fetch: world.fetch, log: (e) => logs.push(e) });
  const server = await new Promise((r) => { const s = app.listen(0, () => r(s)); });
  servers.push(server);
  const base = `http://127.0.0.1:${server.address().port}`;
  const get = async (search, init) => { const res = await fetch(`${base}/api/wrap${search}`, init); return { res, body: await res.json().catch(() => null) }; };
  return { get, world, time, cfg, logs, base };
}
const okWrap = ({ res, body }) => { expect(res.status).toBe(200); expect(validateWrap(body)).toEqual({ ok: true, errors: [] }); return body; };
const okErr = ({ res, body }, status, code) => { expect(res.status).toBe(status); expect(validateError(body).errors).toEqual([]); expect(body.error.code).toBe(code); return body.error; };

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

  it("the global GitHub budget is spent only when no wrap is stored", async () => {
    const { get } = await start({ config: { throttle: { perIpPerMinute: 100, globalPerMinute: 1 } } });
    okWrap(await get("?username=meera-builds"));
    okWrap(await get("?username=meera-builds")); // stored: no budget needed
    okErr(await get("?username=someone-else"), 429, "RATE_LIMITED");
  });

  it("after GitHub rate-limits, lookups skip upstream until the retry time", async () => {
    const limited = await start({ world: fakeGithub({ graphql: () => new Response("", { status: 429, headers: { "retry-after": "90" } }) }), now: new Date().toISOString() });
    okErr(await limited.get("?username=meera-builds"), 503, "UPSTREAM_UNAVAILABLE");
    const before = limited.world.calls.length;
    expect(okErr(await limited.get("?username=someone-else"), 503, "UPSTREAM_UNAVAILABLE").retryAt).toBeTruthy();
    expect(limited.world.calls).toHaveLength(before);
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

describe("stored wraps and budget", () => {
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
    expect(world.queries.length).toBeGreaterThan(1);
    expect(new Set(world.queries).size).toBe(world.queries.length); // a second collection would repeat every query
  });

  it("a stored wrap avoids recollection and still reports current released years", async () => {
    const { get, world, cfg } = await start({ config: { releasedYears: [2026] } });
    okWrap(await get("?username=meera-builds"));
    const calls = world.calls.length;
    cfg.releasedYears = [2025, 2026];
    const hit = okWrap(await get("?username=meera-builds"));
    expect(world.calls).toHaveLength(calls);
    expect(hit.releasedYears).toEqual([2025, 2026]);
  });

  it("serves the stored wrap the same day, rebuilds it once a new day completes, and falls back to it while GitHub fails", async () => {
    const { get, world, time, logs } = await start();
    const first = okWrap(await get("?username=meera-builds"));
    expect(logs.at(-1)).toMatchObject({ source: "github", complete: true });
    time.t += 3600_000;
    const calls = world.calls.length;
    expect(okWrap(await get("?username=meera-builds"))).toEqual(first); // same day: stored, no GitHub
    expect(world.calls).toHaveLength(calls);

    time.t += 86_400_000;
    const good = world.graphql;
    world.graphql = () => new Response("", { status: 500 });
    expect(okWrap(await get("?username=meera-builds"))).toEqual(first); // refresh failed: the stored wrap, not an error
    expect(logs.at(-1)).toMatchObject({ source: "store", refresh: "new_day", fallback: "unavailable" });
    world.graphql = good;
    const next = okWrap(await get("?username=meera-builds"));
    expect(next.asOf).toBe("2026-11-28");
    expect(logs.at(-1)).toMatchObject({ source: "github", refresh: "new_day" });
  });

  it("never rebuilds a finished edition, including this year's from December 1", async () => {
    const { get, world, time } = await start({ config: { releasedYears: [2025, 2026] }, now: "2026-12-05T12:00:00Z" });
    expect(okWrap(await get("?username=meera-builds&year=2025")).asOf).toBe("2025-11-30");
    expect(okWrap(await get("?username=meera-builds&year=2026")).asOf).toBe("2026-11-30");
    time.t += 20 * 86_400_000;
    const calls = world.calls.length;
    okWrap(await get("?username=meera-builds&year=2025"));
    okWrap(await get("?username=meera-builds&year=2026"));
    expect(world.calls).toHaveLength(calls);
  });

  it("retries an incomplete wrap at most once an hour", async () => {
    const { get, world, time, logs } = await start({ world: fakeGithub({ search: () => new Response("", { status: 500 }) }) });
    expect(okWrap(await get("?username=meera-builds")).coverage.state).toBe("partial");
    time.t += 30 * 60_000;
    const calls = world.calls.length;
    okWrap(await get("?username=meera-builds"));
    expect(world.calls).toHaveLength(calls);
    time.t += 30 * 60_000;
    world.search = () => json({ items: [] });
    expect(okWrap(await get("?username=meera-builds")).coverage.state).toBe("complete");
    expect(logs.at(-1)).toMatchObject({ source: "github", refresh: "incomplete" });
  });

  it("stores each view and time zone separately and never stores an error", async () => {
    const { get, world } = await start({ world: fakeGithub({ graphql: () => new Response("", { status: 500 }) }) });
    okErr(await get("?username=meera-builds"), 503, "UPSTREAM_UNAVAILABLE");
    world.graphql = () => json({ data: sample("profile") });
    okWrap(await get("?username=meera-builds")); // the failure was not stored, so this lookup reaches GitHub
    const calls = world.calls.length;
    okWrap(await get("?username=meera-builds&tz=Asia/Kolkata"));
    expect(world.calls.length).toBeGreaterThan(calls);
  });

  it("logs the wrap source, duration, call count and coverage reasons without usernames", async () => {
    const { get, logs } = await start({ world: fakeGithub({ search: () => new Response("", { status: 500 }) }) });
    await get("?username=meera-builds");
    expect(logs.at(-1)).toMatchObject({ event: "wrap", source: "github", complete: false });
    expect(logs.at(-1).upstreamCalls).toBeGreaterThan(0);
    expect(JSON.stringify(logs)).not.toMatch(/meera/);
  });

  it("the in-process store and limiter stay bounded", () => {
    const store = createMemoryStore({ max: 2 });
    for (const k of ["a", "b", "c"]) store.save(k, { wrap: { asOf: "2026-11-27" }, complete: true }, {});
    expect(store.size()).toBe(2);
    expect(store.get("a")).toBeNull();
    let t = 0;
    const lim = createLimiter({ limit: 1, windowMs: 100, maxKeys: 2, clock: () => t });
    lim.hit("x"); lim.hit("y"); t = 500; lim.hit("z");
    expect(lim.hit("z").ok).toBe(false);
    expect(lim.hit("x").ok).toBe(true);
  });
});
