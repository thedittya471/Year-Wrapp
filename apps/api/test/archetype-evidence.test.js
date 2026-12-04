import { expect, it } from "vitest";
import { collectArchetypeEvidence } from "../src/github/archetype-evidence.js";

it("checks merge actors and counts distinct textual file changes, skipping excluded files and merge sizes", async () => {
  const date = "2026-03-01T00:00:00.000Z";
  const repos = Array.from({ length: 3 }, (_, id) => ({ id, visibility: "public", fullName: `me/repo-${id}` }));
  const activities = repos.map(({ id }) => ({ kind: "commit_authored", artifactId: String(id), repoId: id, occurredAt: date }));
  const snapshot = { window: { start: "2026-01-01T00:00:00.000Z", end: "2027-01-01T00:00:00.000Z" }, profile: { id: "user", login: "me" },
    coverage: ["projects", "discovery", "owned_repos", "collaboration"].map((source) => ({ source, state: "complete" })),
    repos, activities, artifacts: activities.map(({ artifactId: id }) => ({ id, sha: id, merge: id === "2" })) };
  const pr = (id, login, author = { __typename: "User", login: "other" }) => ({ id, mergedAt: date, author,
    repository: { isPrivate: false }, mergedBy: { __typename: "User", login } });
  const edit = (filename, patch = "+x") => ({ filename, additions: 90, deletions: 10, patch });
  const session = {
    graphql: async () => ({ errors: [], data: { authored: { issueCount: 1 }, merges: {
      issueCount: 31, pageInfo: { hasNextPage: false }, nodes: [pr("a", "me"), pr("a", "me"), pr("b", "someone-else"), pr("c", "me", { __typename: "Bot" })],
    } } }),
    restPaged: async (path, _params, { pick }) => ({ complete: true, items: pick({ sha: path.split("/").at(-1), files: [
      edit("src/work.ts"), edit("Dockerfile"), edit("vendor/skip.go"), edit("pnpm-lock.yaml"), { ...edit("pic.png"), patch: undefined },
    ] }) }),
  };
  const result = await collectArchetypeEvidence(session, snapshot);
  expect(result.merges).toMatchObject({ total: 1, others: 1, authored: 1, reviews: 0 });
  expect(result.changes).toMatchObject({ languages: new Map([["TypeScript", 300]]), repoCount: 3,
    architectureCommits: 3, categories: 1, commitSizes: [200, 200], totalLines: 400, median: 200 });
  session.restPaged = async () => ({ complete: false, items: [edit("src/work.ts")] });
  expect((await collectArchetypeEvidence(session, snapshot)).changes).toBeNull();
});

it("counts only quiet projects with complete release data and no published release before the cutoff", async () => {
  const date = "2026-02-01T00:00:00Z";
  const snapshot = { window: { start: "2026-01-01T00:00:00Z", end: "2027-01-01T00:00:00Z" }, profile: { id: "me", login: "me" },
    coverage: [{ source: "owned_repos", state: "complete" }], artifacts: [],
    activities: [{ kind: "release_published", repoId: 0, occurredAt: date }],
    repos: Array.from({ length: 10 }, (_, id) => ({ id, fullName: `me/repo-${id}`, ownerId: "me", archived: false,
      createdAt: date, pushedAt: date, updatedAt: date })) };
  const checked = [];
  const session = {
    graphql: async () => ({ data: {}, errors: [] }),
    restPaged: async (path, _params, { pick }) => {
      const id = Number(/repo-(\d+)/.exec(path)[1]);
      checked.push(id);
      const releases = id === 1 ? [{ draft: false, published_at: date }] : id === 2 ? [{ draft: true }] : [];
      return { complete: id !== 3, items: pick(releases) };
    },
  };
  const result = await collectArchetypeEvidence(session, snapshot);
  expect(checked).not.toContain(0);
  expect([...result.unreleasedRepos]).toEqual([2, 4, 5, 6, 7, 8, 9]);
});
