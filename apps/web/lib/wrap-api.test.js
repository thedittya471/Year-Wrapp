import { describe, expect, it } from "vitest";
import builder from "@wrap/contracts/fixtures/builder.json";
import errorFixture from "@wrap/contracts/fixtures/error.json";
import partial from "@wrap/contracts/fixtures/partial.json";
import { createLookup, fetchWrap } from "./wrap-api.js";

const json = (body, status = 200) => () => Promise.resolve(new Response(JSON.stringify(body), { status }));
const run = (fetch, args = {}) => fetchWrap({ baseUrl: "http://api.test", username: "meera", fetch, ...args });

describe("fetchWrap", () => {
  it("builds an encoded request and omits year by default", async () => {
    const urls = [];
    await run((u) => { urls.push(u); return json(builder)(); }, { username: "a b&c" });
    await run((u) => { urls.push(u); return json(builder)(); }, { year: 2026 });
    expect(urls[0]).toBe("http://api.test/api/wrap?username=a+b%26c");
    expect(urls[1]).toBe("http://api.test/api/wrap?username=meera&year=2026");
  });

  it("avoids a cross-origin redirect when the API base URL has a trailing slash", async () => {
    const urls = [];
    const result = await run((url) => {
      urls.push(url);
      return json(builder)();
    }, { baseUrl: "https://api.test/" });
    expect(urls).toEqual(["https://api.test/api/wrap?username=meera"]);
    expect(result.ok).toBe(true);
  });

  it("passes the local time zone to the recap API", async () => {
    await run((url) => {
      expect(new URL(url).searchParams.get("tz")).toBe("Asia/Kolkata");
      return json(builder)();
    }, { recap: true, timeZone: "Asia/Kolkata" });
  });

  it("accepts complete and partial wraps", async () => {
    expect(await run(json(builder))).toEqual({ ok: true, wrap: builder });
    expect((await run(json(partial))).wrap.coverage.state).toBe("partial");
  });

  it("returns API errors with code, field and retry time", async () => {
    const r = await run(json(errorFixture, 429));
    expect(r).toMatchObject({ ok: false, error: { kind: "api", status: 429, code: "RATE_LIMITED", retryAt: "2026-11-27T12:05:00Z" } });
    const bad = await run(json({ error: { code: "INVALID_YEAR", message: "m", field: "year" } }, 400));
    expect(bad.error).toMatchObject({ code: "INVALID_YEAR", field: "year" });
  });

  it("retries a network rejection once, then reports offline", async () => {
    let calls = 0;
    const down = () => { calls++; return Promise.reject(new TypeError("fetch failed")); };
    expect((await run(down, { retryMs: 1 })).error.kind).toBe("offline");
    expect(calls).toBe(2);
    calls = 0;
    const restarting = () => calls++ ? json(builder)() : Promise.reject(new TypeError("fetch failed"));
    expect((await run(restarting, { retryMs: 1 })).ok).toBe(true);
  });

  it("classifies non-JSON and mismatched payloads as malformed, never as a story", async () => {
    expect((await run(() => Promise.resolve(new Response("<html>", { status: 200 })))).error.kind).toBe("malformed");
    expect((await run(json(errorFixture, 200))).error.kind).toBe("malformed"); // error payload on a 200
    expect((await run(json(builder, 500))).error.kind).toBe("malformed"); // wrap payload on a failure
    expect((await run(json({ ...builder, scenes: [] }))).error.kind).toBe("malformed");
    expect((await run(json({ nope: 1 }, 502))).error.kind).toBe("malformed");
  });

  it("reports an aborted request as aborted, not as an error", async () => {
    const c = new AbortController();
    const fetch = (u, { signal }) => new Promise((_, rej) => signal.addEventListener("abort", () => rej(new DOMException("x", "AbortError"))));
    const p = run(fetch, { signal: c.signal });
    c.abort();
    expect(await p).toEqual({ aborted: true });
  });
});

describe("createLookup", () => {
  const delayed = () => {
    const pending = [];
    const fetch = (url, { signal }) => new Promise((resolve, reject) => {
      pending.push({ url, resolve, reject });
      signal.addEventListener("abort", () => reject(new DOMException("x", "AbortError")));
    });
    return { fetch, pending };
  };
  const wrapFor = (name) => new Response(JSON.stringify({ ...builder, username: name }), { status: 200 });

  it("one submit makes one request and ends ready", async () => {
    const states = [];
    const calls = [];
    const l = createLookup({ baseUrl: "", fetch: (u) => { calls.push(u); return Promise.resolve(wrapFor("meera")); }, onState: (s) => states.push(s) });
    await l.submit("meera");
    expect(calls).toHaveLength(1);
    expect(states.map((s) => s.status)).toEqual(["loading", "ready"]);
  });

  it("two delayed responses delivered out of order: the displayed story is the last submitted handle's", async () => {
    const { fetch, pending } = delayed();
    const states = [];
    const l = createLookup({ baseUrl: "", fetch, onState: (s) => states.push(s) });
    const first = l.submit("first-user");
    const second = l.submit("second-user");
    pending[1].resolve(wrapFor("second-user"));
    await second;
    pending[0].resolve(wrapFor("first-user")); // late, and already aborted
    await first;
    const last = states.at(-1);
    expect(last.status).toBe("ready");
    expect(last.wrap.username).toBe("second-user");
    expect(states.filter((s) => s.status === "ready")).toHaveLength(1);
  });

  it("an aborted late success cannot overwrite a newer error", async () => {
    const { fetch, pending } = delayed();
    const states = [];
    const l = createLookup({ baseUrl: "", fetch, onState: (s) => states.push(s) });
    const first = l.submit("a");
    const second = l.submit("b");
    pending[1].resolve(new Response(JSON.stringify(errorFixture), { status: 429 }));
    await second;
    pending[0].resolve(wrapFor("a"));
    await first;
    expect(states.at(-1)).toMatchObject({ status: "error", username: "b" });
  });
});
