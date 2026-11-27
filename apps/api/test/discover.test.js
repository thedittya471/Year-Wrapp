import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { createGithubClient } from "../src/github/client.js";
import { discover, ProfileError } from "../src/github/discover.js";

const sample = (n) => JSON.parse(readFileSync(new URL(`./fixtures/github/${n}.json`, import.meta.url), "utf8"));
const LIMITS = { maxRequests: 10, maxPages: 3, deadlineMs: 1000, requestTimeoutMs: 100 };
const WINDOW = { start: "2026-01-01T00:00:00.000Z", end: "2026-11-28T00:00:00.000Z", empty: false };
const now = () => new Date("2026-11-28T10:00:00Z");

// route(url, init) -> Response | undefined; defaults serve the samples.
function run({ profile = sample("profile"), repos = sample("owned-repos"), graphql, rest, window = WINDOW } = {}) {
  const calls = [];
  const fetch = async (url) => {
    calls.push(String(url));
    if (String(url).endsWith("/graphql")) return graphql?.() ?? new Response(JSON.stringify({ data: profile }));
    return rest?.() ?? new Response(JSON.stringify(repos));
  };
  const session = createGithubClient({ token: "t", fetch, limits: LIMITS }).lookup();
  return { calls, result: discover(session, { username: "Meera-Builds", window, now }) };
}
const gql = (body) => () => new Response(JSON.stringify(body));
const cloneProfile = () => structuredClone(sample("profile"));

describe("discover", () => {
  it("resolves the user and only explicitly public candidate repos, deduplicated", async () => {
    const out = await run().result;
    expect(out.profile).toEqual({ id: "U_meera", login: "meera-builds", createdAt: "2025-06-01T00:00:00Z", url: "https://github.com/meera-builds" });
    expect(out.repos.map((r) => r.id).sort()).toEqual(["R_map", "R_mdocs", "R_old"]);
    expect(out.candidates).toEqual({ commits: ["R_map"], pullRequests: ["R_mdocs", "R_map"], issues: [], reviews: [] });
    expect(out.repos.find((r) => r.id === "R_mdocs")).toMatchObject({ ownerId: "U_proj", license: "Apache-2.0", visibility: "public", licenseCheckedAt: "2026-11-28T10:00:00.000Z" });
    expect(out.coverage.every((c) => c.state === "complete")).toBe(true);
  });

  it("uses the canonical login GitHub returns (renamed account)", async () => {
    const p = cloneProfile();
    p.repositoryOwner.login = "meera-renamed";
    expect((await run({ profile: p }).result).profile.login).toBe("meera-renamed");
  });

  it("an organization handle and a missing user are distinct errors", async () => {
    const org = await run({ profile: { repositoryOwner: { __typename: "Organization", id: "O_1", login: "acme", url: "u" } } }).result.catch((e) => e);
    expect(org).toBeInstanceOf(ProfileError);
    expect(org.code).toBe("ORGANIZATION_HANDLE");
    const missing = await run({ profile: { repositoryOwner: null } }).result.catch((e) => e);
    expect(missing.code).toBe("USER_NOT_FOUND");
    const notFound = await run({ graphql: gql({ data: null, errors: [{ type: "NOT_FOUND" }] }) }).result.catch((e) => e);
    expect(notFound.kind).toBe("not_found");
  });

  it("a failed profile lookup throws instead of returning an empty profile", async () => {
    for (const status of [401, 500]) {
      await expect(run({ graphql: () => new Response("", { status }) }).result).rejects.toThrow();
    }
  });

  it("drops private and unknown-visibility repos but notes restricted activity", async () => {
    const p = cloneProfile();
    const cc = p.repositoryOwner.contributionsCollection;
    cc.hasAnyRestrictedContributions = true;
    cc.commitContributionsByRepository.push({ repository: { ...cc.commitContributionsByRepository[0].repository, id: "R_priv", isPrivate: true } });
    const unknown = { ...cc.commitContributionsByRepository[0].repository };
    delete unknown.isPrivate;
    cc.commitContributionsByRepository.push({ repository: { ...unknown, id: "R_unknown" } });
    const out = await run({ profile: p }).result;
    expect(out.repos.map((r) => r.id)).not.toContain("R_priv");
    expect(out.repos.map((r) => r.id)).not.toContain("R_unknown");
    expect(out.restricted).toBe(true);
  });

  it("keeps an old repo as owned context in a quiet year", async () => {
    const p = cloneProfile();
    Object.assign(p.repositoryOwner.contributionsCollection, { commitContributionsByRepository: [], pullRequestContributionsByRepository: [] });
    const out = await run({ profile: p }).result;
    expect(out.candidates).toEqual({ commits: [], pullRequests: [], issues: [], reviews: [] });
    expect(out.ownedRepoIds).toContain("R_old");
    expect(out.repos.find((r) => r.id === "R_old")).toMatchObject({ license: null, createdAt: "2023-04-01T00:00:00Z" });
  });

  it("records a grouped-repo cap as incomplete even though HTTP succeeded", async () => {
    const p = cloneProfile();
    const base = p.repositoryOwner.contributionsCollection.commitContributionsByRepository[0].repository;
    p.repositoryOwner.contributionsCollection.commitContributionsByRepository = Array.from({ length: 100 }, (_, i) => ({ repository: { ...base, id: `R_${i}` } }));
    const out = await run({ profile: p }).result;
    expect(out.coverage.find((c) => c.source === "discovery")).toEqual({ source: "discovery", state: "incomplete", reason: "grouped_repo_cap" });
  });

  it("missing contribution data with GraphQL errors is incomplete, not empty", async () => {
    const p = cloneProfile();
    delete p.repositoryOwner.contributionsCollection;
    const out = await run({ graphql: gql({ data: p, errors: [{ message: "boom" }] }) }).result;
    expect(out.coverage.find((c) => c.source === "discovery")).toMatchObject({ state: "incomplete", reason: "graphql_errors" });
  });

  it("a truncated or failed owned-repos listing is marked, other data kept", async () => {
    const out = await run({ rest: () => new Response("", { status: 500 }) }).result;
    expect(out.coverage.find((c) => c.source === "owned_repos")).toMatchObject({ state: "unknown", reason: "unavailable" });
    expect(out.repos.map((r) => r.id)).toContain("R_map");
    const page = () => new Response(JSON.stringify(sample("owned-repos")), { headers: { link: '<https://api.github.com/x?page=2>; rel="next"' } });
    const capped = await run({ rest: page }).result;
    expect(capped.coverage.find((c) => c.source === "owned_repos")).toMatchObject({ state: "incomplete", reason: "page_cap" });
  });

  it("an auth failure on the repo listing is surfaced, not hidden", async () => {
    await expect(run({ rest: () => new Response("", { status: 401 }) }).result).rejects.toMatchObject({ kind: "auth" });
  });

  it("calendar-only contributions never become artifacts or activities", async () => {
    const out = await run().result;
    expect(out).not.toHaveProperty("artifacts");
    expect(out).not.toHaveProperty("activities");
  });

  it("an empty January 1 window still resolves the profile and is not marked incomplete", async () => {
    const out = await run({ window: { ...WINDOW, end: WINDOW.start, empty: true } }).result;
    expect(out.coverage.find((c) => c.source === "discovery").state).toBe("complete");
  });
});
