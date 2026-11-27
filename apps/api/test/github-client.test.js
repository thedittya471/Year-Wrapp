import { describe, expect, it } from "vitest";
import { API_ORIGIN, createGithubClient, GithubError } from "../src/github/client.js";

const TOKEN = "ghp_supersecret";
const LIMITS = { maxRequests: 10, maxPages: 3, deadlineMs: 1000, requestTimeoutMs: 50 };
const json = (body, init = {}) => new Response(JSON.stringify(body), { status: 200, ...init });

function setup(handler, { limits = LIMITS, clock } = {}) {
  const calls = [];
  const fetch = async (url, init) => { calls.push({ url: String(url), init }); return handler(calls.length, String(url), init); };
  return { calls, session: createGithubClient({ token: TOKEN, fetch, limits, clock }).lookup() };
}
const failure = async (p) => p.then(() => { throw new Error("expected failure"); }, (e) => e);

describe("REST", () => {
  it("sends the token to the fixed origin and encodes params", async () => {
    const { calls, session } = setup(() => json({ ok: 1 }));
    await session.rest("/users/a", { q: "a b&c" });
    expect(calls[0].url).toBe(`${API_ORIGIN}/users/a?q=a+b%26c`);
    expect(calls[0].init.headers.authorization).toBe(`Bearer ${TOKEN}`);
  });

  it("follows two pages", async () => {
    const { calls, session } = setup((n) => json([n], n === 1 ? { headers: { link: `<${API_ORIGIN}/x?page=2>; rel="next"` } } : {}));
    expect(await session.restPaged("/x")).toEqual({ items: [1, 2], complete: true });
    expect(calls).toHaveLength(2);
  });

  it("stops at the page cap and reports it", async () => {
    const { calls, session } = setup((n) => json([n], { headers: { link: `<${API_ORIGIN}/x?page=${n + 1}>; rel="next"` } }));
    const r = await session.restPaged("/x");
    expect(r).toMatchObject({ complete: false, reason: "page_cap", items: [1, 2, 3] });
    expect(calls).toHaveLength(3);
  });

  it("stops at the request budget with the reason", async () => {
    const { calls, session } = setup((n) => json([n], { headers: { link: `<${API_ORIGIN}/x?page=${n + 1}>; rel="next"` } }),
      { limits: { ...LIMITS, maxRequests: 2 } });
    expect(await session.restPaged("/x")).toMatchObject({ complete: false, reason: "request_cap", items: [1, 2] });
    expect(calls).toHaveLength(2);
    expect((await failure(session.rest("/y"))).reason).toBe("request_cap");
    expect(calls).toHaveLength(2);
  });

  it("stops at the deadline", async () => {
    let t = 0;
    const { calls, session } = setup((n) => { t += 600; return json([n], { headers: { link: `<${API_ORIGIN}/x?p=${n + 1}>; rel="next"` } }); }, { clock: () => t });
    expect(await session.restPaged("/x")).toMatchObject({ complete: false, reason: "deadline", items: [1, 2] });
    expect(calls).toHaveLength(2);
  });

  it("never sends the token to an unexpected pagination origin", async () => {
    const { calls, session } = setup(() => json([1], { headers: { link: `<https://evil.example/x?page=2>; rel="next"` } }));
    expect(await session.restPaged("/x")).toMatchObject({ complete: false, reason: "unexpected_pagination_origin", items: [1] });
    expect(calls).toHaveLength(1);
  });

  it("keeps page one when page two fails", async () => {
    const { session } = setup((n) => (n === 1 ? json([1], { headers: { link: `<${API_ORIGIN}/x?page=2>; rel="next"` } }) : new Response("", { status: 503 })));
    expect(await session.restPaged("/x")).toMatchObject({ complete: false, reason: "unavailable", items: [1] });
  });
});

describe("classified errors", () => {
  const cases = [
    ["401", () => new Response("", { status: 401 }), "auth"],
    ["403 rate limit", () => new Response("", { status: 403, headers: { "x-ratelimit-remaining": "0", "x-ratelimit-reset": "2000000000" } }), "rate_limited"],
    ["403 other", () => new Response("", { status: 403 }), "forbidden"],
    ["429", () => new Response("", { status: 429, headers: { "retry-after": "30" } }), "rate_limited"],
    ["404", () => new Response("", { status: 404 }), "not_found"],
    ["500", () => new Response("", { status: 500 }), "unavailable"],
    ["malformed JSON", () => new Response("{nope", { status: 200 }), "bad_response"],
    ["network failure", () => { throw new TypeError("fetch failed"); }, "unavailable"],
  ];
  for (const [name, make, kind] of cases) {
    it(`${name} -> ${kind}`, async () => {
      const { session } = setup(make);
      const err = await failure(session.rest("/x"));
      expect(err).toBeInstanceOf(GithubError);
      expect(err.kind).toBe(kind);
      expect(JSON.stringify(err) + err.message).not.toContain(TOKEN);
    });
  }

  it("gives a retry time from retry-after and from the reset header", async () => {
    const a = await failure(setup(() => new Response("", { status: 429, headers: { "retry-after": "30" } }), { clock: () => 0 }).session.rest("/x"));
    expect(a.retryAt).toBe("1970-01-01T00:00:30.000Z");
    const b = await failure(setup(() => new Response("", { status: 403, headers: { "x-ratelimit-remaining": "0", "x-ratelimit-reset": "2000000000" } })).session.rest("/x"));
    expect(b.retryAt).toBe("2033-05-18T03:33:20.000Z");
  });

  it("a timed-out request is classified as timeout", async () => {
    const { session } = setup((n, url, init) => new Promise((_, reject) => init.signal.addEventListener("abort", () => reject(init.signal.reason))));
    expect((await failure(session.rest("/slow"))).kind).toBe("timeout");
  });
});

describe("GraphQL", () => {
  it("returns partial data together with field errors", async () => {
    const { calls, session } = setup(() => json({ data: { user: { id: 1 }, viewer: null }, errors: [{ message: "x", path: ["viewer"] }] }));
    const r = await session.graphql("query($l:String!){user(login:$l){id}}", { l: "a" });
    expect(r.data.user.id).toBe(1);
    expect(r.errors).toHaveLength(1);
    expect(JSON.parse(calls[0].init.body).variables).toEqual({ l: "a" });
  });
  it("errors without data are classified", async () => {
    for (const [type, kind] of [["RATE_LIMITED", "rate_limited"], ["NOT_FOUND", "not_found"], ["OTHER", "bad_response"], [undefined, "bad_response"]]) {
      const err = await failure(setup(() => json({ errors: [{ type }] })).session.graphql("q"));
      expect(err.kind).toBe(kind);
    }
  });
});
