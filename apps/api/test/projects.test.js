import { describe, expect, it } from "vitest";
import { createGithubClient } from "../src/github/client.js";
import { collectProjects } from "../src/github/projects.js";

const LIMITS = { maxRequests: 10, maxPages: 2, deadlineMs: 1000, requestTimeoutMs: 100 };
const WINDOW = { start: "2026-01-01T00:00:00.000Z", end: "2026-11-28T00:00:00.000Z", empty: false };
const profile = { id: "U_me", login: "me", createdAt: "2020-01-01T00:00:00Z", url: "https://github.com/me" };
const repo = (id, extra = {}) => ({ id, ownerId: "U_me", fullName: `me/${id}`, url: `https://github.com/me/${id}`, visibility: "public", fork: false, defaultBranch: "main", license: null, createdAt: "2026-03-01T00:00:00Z", ...extra });
const commit = (sha, date, { author = { node_id: "U_me" }, committerDate, message = `msg ${sha}\n\nbody` } = {}) => ({
  sha, author, commit: { message, author: { date }, committer: { date: committerDate ?? date } } });
const json = (b, init) => new Response(JSON.stringify(b), init);

function run(input, serve) {
  const calls = [];
  const fetch = async (url) => { const u = new URL(url); calls.push(u); return serve(u, calls.length); };
  const session = createGithubClient({ token: "t", fetch, limits: LIMITS }).lookup();
  return { calls, result: collectProjects(session, { profile, window: WINDOW, candidates: { commits: [] }, ownedRepoIds: [], ...input }) };
}

describe("collectProjects", () => {
  it("an owned setup-only repo earns a creation activity and nothing else", async () => {
    const r = repo("setup");
    const { result, calls } = run({ repos: [r], ownedRepoIds: ["setup"] }, () => json([]));
    const out = await result;
    expect(out.activities).toEqual([{ artifactId: "setup", repoId: "setup", kind: "repo_created", occurredAt: r.createdAt, subjectId: "U_me" }]);
    expect(out.artifacts[0]).toMatchObject({ kind: "repo", url: r.url });
    expect(calls).toHaveLength(0);
  });

  it("checks recently pushed owned repos missing from contribution discovery", async () => {
    const r = repo("fallback", { pushedAt: "2026-05-02T00:00:00Z" });
    const { result, calls } = run({ repos: [r], ownedRepoIds: [r.id] }, () => json([commit("visible", r.pushedAt)]));
    expect((await result).activities.map((a) => a.kind)).toEqual(["repo_created", "commit_authored"]);
    expect(calls.map((u) => u.pathname)).toEqual(["/repos/me/fallback/commits"]);
  });

  it("an empty repo (409) is quiet, not a coverage problem", async () => {
    const out = await run({ repos: [repo("e")], candidates: { commits: ["e"] } }, () => json({}, { status: 409 })).result;
    expect(out.activities).toEqual([]);
    expect(out.coverage[0].state).toBe("complete");
  });

  it("a fork without authored changes yields nothing, and fork creation is not authorship", async () => {
    const f = repo("fork", { fork: true });
    const out = await run({ repos: [f], ownedRepoIds: ["fork"], candidates: { commits: ["fork"] } }, () => json([])).result;
    expect(out.activities).toEqual([]);
    expect(out.origins).toEqual([]);
  });

  it("dedupes SHAs, omits unlinked authors, uses author date, and applies the window locally", async () => {
    const items = [
      commit("a", "2026-05-01T10:00:00Z"),
      commit("a", "2026-05-01T10:00:00Z"), // duplicate SHA
      commit("unlinked", "2026-05-02T10:00:00Z", { author: null }),
      commit("other", "2026-05-02T10:00:00Z", { author: { node_id: "U_other" } }),
      commit("b", "2026-06-01T00:00:00Z", { committerDate: "2026-12-01T00:00:00Z" }), // author date counts
      commit("early", "2025-12-31T23:59:59Z"), // outside window despite API
      commit("edge", "2026-11-28T00:00:00Z"), // exactly at upper bound
    ];
    const { result, calls } = run({ repos: [repo("p")], candidates: { commits: ["p"] } }, () => json(items));
    const out = await result;
    expect(out.activities.map((a) => a.artifactId)).toEqual(["p:a", "p:b"]);
    expect(out.artifacts[0]).toMatchObject({ id: "p:a", kind: "commit", title: "msg a", url: "https://github.com/me/p/commit/a" });
    expect(calls[0].pathname).toBe("/repos/me/p/commits");
    expect(Object.fromEntries(calls[0].searchParams)).toMatchObject({ author: "me", sha: "main", since: WINDOW.start, until: WINDOW.end });
  });

  it("retains a flag for explicit AI co-author trailers without retaining addresses or message bodies", async () => {
    const at = "2026-05-01T10:00:00Z";
    const items = [
      commit("a", at, { message: "Implement feature\n\nCo-Authored-By: Claude Sonnet 4.6 <noreply@anthropic.com>" }),
      commit("b", at, { message: "Fix test\n\nCo-authored-by: Copilot copilot@github.com" }),
      commit("c", at, { message: "Discuss Copilot\n\nCo-authored-by: Claude Smith <human@example.com>" }),
      commit("d", at, { message: "Discuss AI\n\nCo-authored-by: Copilot copilot@github.com\n\nThis was an example." }),
    ];
    const out = await run({ repos: [repo("p")], candidates: { commits: ["p"] } }, () => json(items)).result;
    expect(out.artifacts.filter(({ aiCoauthor }) => aiCoauthor).map(({ id }) => id)).toEqual(["p:a", "p:b"]);
    expect(JSON.stringify(out.artifacts)).not.toMatch(/@(anthropic\.com|github\.com|example\.com)/);
  });

  it("a flashback origin is kept separately and never counted in-year", async () => {
    const old = repo("old", { createdAt: "2024-02-01T00:00:00Z" });
    const out = await run({ repos: [old], ownedRepoIds: ["old"], candidates: { commits: ["old"] } }, () => json([commit("x", "2026-04-01T00:00:00Z")])).result;
    expect(out.origins).toHaveLength(1);
    expect(out.origins[0]).toMatchObject({ artifactId: "old", occurredAt: "2024-02-01T00:00:00Z" });
    expect(out.activities.map((a) => a.kind)).toEqual(["commit_authored"]);
    expect(out.artifacts.map((a) => a.id)).not.toContain("old");
  });

  it("a capped second page is reported as incomplete for that repo", async () => {
    const link = { headers: { link: '<https://api.github.com/repos/me/p/commits?page=2>; rel="next"' } };
    const out = await run({ repos: [repo("p")], candidates: { commits: ["p"] } }, () => json([commit("a", "2026-05-01T00:00:00Z")], link)).result;
    expect(out.activities).toHaveLength(1);
    expect(out.coverage[0]).toMatchObject({ state: "incomplete", reason: "page_cap", repoIds: ["p"] });
  });

  it("stops at the repo cap and request budget, marking the rest", async () => {
    const repos = ["a", "b", "c"].map((id) => repo(id));
    const capped = await run({ repos, candidates: { commits: ["a", "b", "c"] }, maxRepos: 2 }, () => json([])).result;
    expect(capped.coverage[0]).toMatchObject({ state: "incomplete", reason: "repo_cap", repoIds: ["c"] });
  });

  it("rate limiting surfaces as an error instead of an empty year", async () => {
    await expect(run({ repos: [repo("p")], candidates: { commits: ["p"] } }, () => new Response("", { status: 429 })).result).rejects.toMatchObject({ kind: "rate_limited" });
  });

  it("another upstream error on one repo keeps other repos' work", async () => {
    const repos = [repo("bad"), repo("good")];
    const out = await run({ repos, candidates: { commits: ["bad", "good"] } },
      (u) => (u.pathname.includes("/bad/") ? new Response("", { status: 500 }) : json([commit("g", "2026-05-01T00:00:00Z")]))).result;
    expect(out.activities.map((a) => a.artifactId)).toEqual(["good:g"]);
    expect(out.coverage[0]).toMatchObject({ state: "incomplete", reason: "unavailable", repoIds: ["bad"] });
  });

  it("makes no commit requests for the empty January 1 window", async () => {
    const { calls, result } = run({ repos: [repo("p")], candidates: { commits: ["p"] }, window: { ...WINDOW, end: WINDOW.start, empty: true } }, () => json([]));
    await result;
    expect(calls).toHaveLength(0);
  });
});
