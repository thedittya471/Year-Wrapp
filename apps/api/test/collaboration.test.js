import { describe, expect, it } from "vitest";
import { OSI_APPROVED } from "../src/github/approved-licenses.js";
import { createGithubClient } from "../src/github/client.js";
import { classifyRepo, collectCollaboration } from "../src/github/collaboration.js";

const LIMITS = { maxRequests: 50, maxPages: 2, deadlineMs: 1000, requestTimeoutMs: 100 };
const WINDOW = { start: "2026-01-01T00:00:00.000Z", end: "2026-11-28T00:00:00.000Z", empty: false };
const profile = { id: "U_me", login: "me", createdAt: "2020-01-01T00:00:00Z", url: "https://github.com/me" };
const json = (b, init) => new Response(JSON.stringify(b), init);

const baseRepo = (o = {}) => ({ node_id: "R_up", full_name: "up/lib", html_url: "https://github.com/up/lib", fork: false, private: false,
  default_branch: "main", created_at: "2020-01-01T00:00:00Z", license: { spdx_id: "MIT" }, owner: { node_id: "U_up" }, ...o });
const pr = (n, o = {}) => ({ node_id: `PR_${n}`, number: n, html_url: `https://github.com/up/lib/pull/${n}`, title: `PR ${n}`, state: "closed", draft: false,
  created_at: "2026-03-01T00:00:00Z", merged_at: null, closed_at: null, merged_by: null, user: { node_id: "U_me" }, base: { repo: baseRepo() }, ...o });
const hit = (p) => ({ ...p.searchFields, node_id: p.node_id, title: p.title, user: p.user, repository_url: "https://api.github.com/repos/up/lib", pull_request: { url: `https://api.github.com/repos/up/lib/pulls/${p.number}`, ...p.searchPullRequest }, created_at: p.created_at, html_url: p.html_url });

// world = { opened: [prs], merged: [prs], issues: [], reviewed: [prs], reviews: {number: [reviews]}, repo }
function run(world, input = {}) {
  const calls = [];
  const all = [...(world.opened ?? []), ...(world.merged ?? []), ...(world.reviewed ?? [])];
  const fetch = async (url) => {
    const u = new URL(url);
    calls.push(u);
    if (u.pathname === "/search/issues") {
      const q = u.searchParams.get("q");
      if (q.includes("is:merged")) return json({ items: (world.merged ?? []).map(hit) });
      if (q.includes("is:issue")) return json({ items: world.issues ?? [] });
      if (q.includes("reviewed-by:")) return json({ items: (world.reviewed ?? []).map(hit) });
      return json({ items: (world.opened ?? []).map(hit) });
    }
    const rv = /\/pulls\/(\d+)\/reviews$/.exec(u.pathname);
    if (rv) return json(world.reviews?.[rv[1]] ?? []);
    const d = /\/pulls\/(\d+)$/.exec(u.pathname);
    if (d) return json(all.find((p) => p.number === Number(d[1])));
    if (u.pathname === "/repos/up/lib") return json(world.repo ?? baseRepo());
    return new Response("", { status: 404 });
  };
  const session = createGithubClient({ token: "t", fetch, limits: LIMITS }).lookup();
  return { calls, result: collectCollaboration(session, { profile, window: WINDOW, now: () => new Date("2026-11-28T00:00:00Z"), ...input }) };
}
const kinds = (out) => out.activities.map((a) => `${a.kind}@${a.occurredAt.slice(0, 10)}`);

describe("pull requests", () => {
  it("one artifact supports opened and merged on different dates; the merger is not the subject", async () => {
    const p = pr(1, { created_at: "2026-10-04T08:00:00Z", merged_at: "2026-10-11T12:00:00Z", closed_at: "2026-10-11T12:00:00Z", merged_by: { node_id: "U_maint" } });
    const out = await run({ opened: [p], merged: [p] }).result; // found by both searches
    expect(out.artifacts).toHaveLength(1);
    expect(out.artifacts[0]).toMatchObject({ id: "PR_1", kind: "pr", state: "merged", mergedBy: "U_maint", actorId: "U_me", repoId: "R_up" });
    expect(kinds(out)).toEqual(["pr_opened@2026-10-04", "pr_merged@2026-10-11"]);
    expect(out.activities.every((a) => a.subjectId === "U_me")).toBe(true);
  });

  it("uses verified search timestamps without a PR detail call for a known public repo", async () => {
    const mergedAt = "2026-10-11T12:00:00Z";
    const p = pr(10, { searchPullRequest: { merged_at: mergedAt }, searchFields: { draft: false, state: "closed", closed_at: mergedAt } });
    const { result, calls } = run({ opened: [p], merged: [p] }, {
      repos: [{ id: "R_up", ownerId: "U_up", fullName: "up/lib", visibility: "public", license: "MIT" }],
    });
    expect(kinds(await result)).toEqual(["pr_opened@2026-03-01", "pr_merged@2026-10-11"]);
    expect(calls.every((u) => u.pathname === "/search/issues")).toBe(true);
  });

  it("December open / January merge: only the in-window action is counted, the opening kept as context", async () => {
    const p = pr(2, { created_at: "2025-12-29T10:00:00Z", merged_at: "2026-01-03T10:00:00Z", closed_at: "2026-01-03T10:00:00Z" });
    const out = await run({ merged: [p] }).result;
    expect(kinds(out)).toEqual(["pr_merged@2026-01-03"]);
    expect(out.artifacts[0].openedAt).toBe("2025-12-29T10:00:00.000Z");
  });

  it("a closed-unmerged PR earns only an opened action", async () => {
    const out = await run({ opened: [pr(3, { closed_at: "2026-03-05T00:00:00Z" })] }).result;
    expect(kinds(out)).toEqual(["pr_opened@2026-03-01"]);
    expect(out.artifacts[0]).toMatchObject({ state: "closed", mergedAt: null });
  });

  it("an open draft is recorded as a draft", async () => {
    const out = await run({ opened: [pr(4, { state: "open", draft: true })] }).result;
    expect(out.artifacts[0]).toMatchObject({ draft: true, state: "open" });
  });

  it("ignores PRs not authored by the profile or on private base repos", async () => {
    const out = await run({ opened: [pr(5, { user: { node_id: "U_other" } }), pr(6, { base: { repo: baseRepo({ private: true }) } })] }).result;
    expect(out.artifacts).toEqual([]);
  });

  it("a fork-to-upstream PR is classified by the base repo, and its repo is returned", async () => {
    const out = await run({ opened: [pr(7)] }).result;
    const base = out.repos.find((r) => r.id === "R_up");
    expect(base).toMatchObject({ ownerId: "U_up", license: "MIT", visibility: "public" });
    expect(classifyRepo(base, profile)).toEqual({ external: true, openSource: true });
  });

  it("an unknown license stays external but not open source", async () => {
    const out = await run({ opened: [pr(8, { base: { repo: baseRepo({ license: null }) } })] }).result;
    expect(classifyRepo(out.repos[0], profile)).toEqual({ external: true, openSource: false });
    expect(out.artifacts).toHaveLength(1);
  });

  it("public visibility alone, an unlisted license, or an owned repo cannot earn the open-source label", () => {
    const repo = { ownerId: "U_up", visibility: "public", license: "Custom-1.0" };
    expect(classifyRepo(repo, profile).openSource).toBe(false);
    expect(classifyRepo({ ...repo, license: "MIT", ownerId: "U_me" }, profile)).toEqual({ external: false, openSource: false });
    expect(OSI_APPROVED.has("MIT")).toBe(true);
  });

  it("searches use encoded qualifiers; an in-range hit exactly at the upper bound is excluded", async () => {
    const p = pr(9, { created_at: "2026-11-28T00:00:00Z" });
    const { calls, result } = run({ opened: [p] });
    const out = await result;
    expect(calls[0].searchParams.get("q")).toContain("author:me is:pr created:2026-01-01T00:00:00.000Z..2026-11-27T23:59:59Z is:public");
    expect(out.activities).toEqual([]);
  });
});

describe("issues and reviews", () => {
  const issue = { node_id: "I_1", title: "Bug", html_url: "https://github.com/up/lib/issues/1", created_at: "2026-04-01T00:00:00Z", user: { node_id: "U_me" }, repository_url: "https://api.github.com/repos/up/lib" };

  it("collects authored public issues and fetches an unknown repo once", async () => {
    const { calls, result } = run({ issues: [issue, { ...issue, node_id: "I_2" }] });
    const out = await result;
    expect(kinds(out)).toEqual(["issue_opened@2026-04-01", "issue_opened@2026-04-01"]);
    expect(calls.filter((c) => c.pathname === "/repos/up/lib")).toHaveLength(1);
  });

  it("a review-only year dates each review by its submission and skips pending and out-of-window reviews", async () => {
    const p = pr(10, { user: { node_id: "U_other" } });
    const reviews = [
      { node_id: "RV_1", user: { node_id: "U_me" }, state: "APPROVED", submitted_at: "2026-05-02T00:00:00Z", html_url: "https://github.com/up/lib/pull/10#r1" },
      { node_id: "RV_2", user: { node_id: "U_me" }, state: "PENDING", submitted_at: null },
      { node_id: "RV_3", user: { node_id: "U_me" }, state: "COMMENTED", submitted_at: "2025-12-31T00:00:00Z" },
      { node_id: "RV_4", user: { node_id: "U_x" }, state: "APPROVED", submitted_at: "2026-05-03T00:00:00Z" },
    ];
    const out = await run({ reviewed: [p], reviews: { 10: reviews } }).result;
    expect(out.artifacts.map((a) => a.id)).toEqual(["RV_1"]);
    expect(out.artifacts[0]).toMatchObject({ kind: "review", prId: "PR_10", repoId: "R_up" });
    expect(kinds(out)).toEqual(["review_submitted@2026-05-02"]);
  });

  it("a self-review of the profile's own PR is not a review story", async () => {
    const own = pr(11); // authored by U_me
    const reviews = [{ node_id: "RV_s", user: { node_id: "U_me" }, state: "COMMENTED", submitted_at: "2026-05-02T00:00:00Z" }];
    const out = await run({ reviewed: [own], reviews: { 11: reviews } }).result;
    expect(out.artifacts).toEqual([]);
  });
});

describe("coverage and failure", () => {
  it("a complete lookup is complete; the empty January 1 window makes no calls", async () => {
    expect((await run({}).result).coverage[0].state).toBe("complete");
    const { calls, result } = run({}, { window: { ...WINDOW, end: WINDOW.start, empty: true } });
    await result;
    expect(calls).toHaveLength(0);
  });

  it("incomplete search results and caps mark coverage incomplete", async () => {
    const calls = [];
    const fetch = async (url) => { calls.push(url); return json({ incomplete_results: true, items: [] }); };
    const session = createGithubClient({ token: "t", fetch, limits: LIMITS }).lookup();
    const out = await collectCollaboration(session, { profile, window: WINDOW });
    expect(out.coverage[0]).toMatchObject({ state: "incomplete", reason: "search_incomplete" });
  });

  it("an inaccessible PR is skipped and flagged, others kept", async () => {
    const good = pr(12);
    const world = { opened: [good, pr(13)] };
    const calls = [];
    const fetch = async (url) => {
      const u = new URL(url); calls.push(u);
      if (u.pathname === "/search/issues") return json({ items: world.opened.map(hit) });
      if (u.pathname.endsWith("/pulls/13")) return new Response("", { status: 404 });
      return json(good);
    };
    const session = createGithubClient({ token: "t", fetch, limits: LIMITS }).lookup();
    const out = await collectCollaboration(session, { profile, window: WINDOW });
    expect(out.artifacts.map((a) => a.id)).toEqual(["PR_12"]);
    expect(out.coverage[0]).toMatchObject({ state: "incomplete", reason: "inaccessible_details" });
  });

  it("rate limiting surfaces instead of looking like an empty year", async () => {
    const session = createGithubClient({ token: "t", fetch: async () => new Response("", { status: 429 }), limits: LIMITS }).lookup();
    await expect(collectCollaboration(session, { profile, window: WINDOW })).rejects.toMatchObject({ kind: "rate_limited" });
  });

  it("another upstream error in one search is recorded while other searches still run", async () => {
    const fetch = async (url) => {
      const q = new URL(url).searchParams.get("q") ?? "";
      return q.includes("is:issue") ? new Response("", { status: 500 }) : json({ items: [] });
    };
    const session = createGithubClient({ token: "t", fetch, limits: LIMITS }).lookup();
    const out = await collectCollaboration(session, { profile, window: WINDOW });
    expect(out.coverage[0]).toMatchObject({ state: "incomplete", reason: "unavailable" });
  });
});
