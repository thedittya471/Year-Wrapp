import { expect, it } from "vitest";
import { collectArchetypeSnapshot } from "../src/github/archetype-evidence.js";

const window = { start: "2026-01-01T00:00:00.000Z", end: "2027-01-01T00:00:00.000Z" };
const repo = (id, owner, language, extra = {}) => ({ id, nameWithOwner: `${owner}/${id}`, url: `https://github.com/${owner}/${id}`, isFork: false,
  isPrivate: false, createdAt: "2026-01-10T00:00:00Z", primaryLanguage: language && { name: language }, owner: { id: owner }, ...extra });
const commit = (oid, authoredDate, message, additions, deletions = 0) => ({ oid, authoredDate, message, additions, deletions });
const history = (nodes, endCursor) => ({ defaultBranchRef: { target: { history: { nodes, pageInfo: { hasNextPage: Boolean(endCursor), endCursor } } } } });
const empty = { totalCount: 0, nodes: [] };

function fakeSession({ commitRepos = [], owned = [], histories = {} }) {
  const calls = [];
  const graphql = async (query, variables) => {
    const name = /query (\w+)/.exec(query)[1];
    calls.push(name);
    if (name.startsWith("WrapArchetype")) return { errors: [], data: { repositoryOwner: { __typename: "User", id: "me", login: "me", createdAt: "2020-01-01T00:00:00Z",
      contributionsCollection: { hasAnyRestrictedContributions: false, pullRequestContributions: empty, pullRequestReviewContributions: empty, issueContributions: empty,
        commitContributionsByRepository: commitRepos.map((repository) => ({ contributions: { totalCount: 1 }, repository })) },
      repositories: { totalCount: owned.length, nodes: owned } } } };
    if (name === "WrapHistory") {
      const data = {};
      for (let i = 0; `r${i}` in variables; i++) data[`r${i}`] = histories[`${variables[`r${i}`]}@${variables[`c${i}`]}`];
      return { errors: [], data };
    }
    const mergedBy = { __typename: "User", login: "me" };
    const pr = (id, author) => ({ id, mergedAt: "2026-03-01T00:00:00Z", repository: { isPrivate: false }, mergedBy, author });
    return { errors: [], data: { authored: { issueCount: 3 }, merges: { issueCount: 3, pageInfo: { hasNextPage: false }, nodes: [
      pr("a", { __typename: "User", login: "other" }), pr("b", { __typename: "User", login: "me" }), pr("c", { __typename: "Bot", login: "bot" }),
    ] } } };
  };
  return { session: { graphql }, calls }; // no rest(): any REST or search call would throw
}

it("builds archetype evidence from GraphQL histories alone, paging commits and measuring lines by repository language", async () => {
  const { session, calls } = fakeSession({
    commitRepos: [repo("R1", "me", "TypeScript"), repo("R2", "u2", "Go")],
    histories: {
      "R1@null": history([commit("a", "2026-02-01T10:00:00Z", "Refactor auth\n\nCo-authored-by: Claude Code <noreply@anthropic.com>", 100, 20),
        commit("b", "2026-02-02T10:00:00Z", "Merge pull request #1 from me/x", 5, 5)], "p2"),
      "R1@p2": history([commit("c", "2026-04-01T10:00:00Z", "Add Dockerfile and CI workflow", 30), commit("old", "2025-12-31T23:00:00Z", "Late", 1)]),
      "R2@null": history([commit("d", "2026-05-01T10:00:00Z", "fix bug", 10, 10)]),
    },
  });
  const snapshot = await collectArchetypeSnapshot(session, { username: "me", window, timeZone: "UTC" });
  expect(calls.filter((name) => name === "WrapHistory")).toHaveLength(2);
  expect(snapshot.coverage.every(({ state }) => state === "complete")).toBe(true);
  expect(snapshot.activities.filter(({ kind }) => kind === "commit_authored")).toHaveLength(4);
  expect(snapshot.boundaryCommits).toEqual([{ occurredAt: "2025-12-31T23:00:00.000Z" }]);
  expect(snapshot.artifacts.find(({ sha }) => sha === "a")).toMatchObject({ aiCoauthor: true, themes: { refactor: true }, merge: false, lines: 120 });
  expect(snapshot.archetypeEvidence.merges).toEqual({ total: 2, others: 1, authored: 3, complete: true });
  expect(snapshot.archetypeEvidence.changes).toMatchObject({ languages: new Map([["TypeScript", 160], ["Go", 20]]), repoCount: 2,
    architectureCommits: 1, categories: 2, commitSizes: [20, 30, 120], totalLines: 170, median: 30, activeMonths: 3 });
});

it("marks capped histories incomplete so commit-based archetypes are not guessed", async () => {
  const { session } = fakeSession({ commitRepos: [repo("R1", "me", "Go")], histories: { "R1@null": history([commit("a", "2026-02-01T10:00:00Z", "x", 1)], "p2") } });
  const snapshot = await collectArchetypeSnapshot(session, { username: "me", window, maxPages: 1 });
  expect(snapshot.coverage.find(({ source }) => source === "projects")).toMatchObject({ state: "incomplete", reason: "page_cap" });
  expect(snapshot.archetypeEvidence.changes).toBeNull();
});

it("reads release history from the repository list for quiet projects", async () => {
  const at = "2026-02-01T00:00:00Z";
  const releases = (i) => i === 0 ? { totalCount: 1, nodes: [{ publishedAt: "2026-03-01T00:00:00Z" }] }
    : i === 1 ? { totalCount: 1, nodes: [{ publishedAt: "2027-02-01T00:00:00Z" }] } : empty;
  const owned = Array.from({ length: 10 }, (_, i) => repo(`P${i}`, "me", "Go", { pushedAt: at, updatedAt: at, isArchived: false, releases: releases(i) }));
  const { session } = fakeSession({ owned });
  const snapshot = await collectArchetypeSnapshot(session, { username: "me", window });
  expect([...snapshot.archetypeEvidence.unreleasedRepos]).toEqual(["P1", "P2", "P3", "P4", "P5", "P6", "P7", "P8", "P9"]);
});
