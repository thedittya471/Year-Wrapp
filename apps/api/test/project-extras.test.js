import { expect, it } from "vitest";
import { createGithubClient } from "../src/github/client.js";
import { collectProjectExtras } from "../src/github/project-extras.js";
import { summarizeActivity } from "../src/wrap/analytics.js";

it("counts authored releases across public owned projects and pages within the recap year", async () => {
  const repos = ["alpha", "beta", "fork"].map((id) => ({
    id, ownerId: "me", fullName: `me/${id}`, url: `https://github.com/me/${id}`, fork: id === "fork",
    createdAt: "2025-01-01T00:00:00Z",
  }));
  const release = (repo, id, extra) => ({ node_id: id, author: { node_id: "me" },
    tag_name: id, published_at: "2026-04-01T00:00:00Z", html_url: `${repo.url}/releases/tag/${id}`, ...extra });
  const secondPage = "https://api.github.com/repos/me/alpha/releases?page=2";
  const client = createGithubClient({
    limits: { maxRequests: 3, maxPages: 2, deadlineMs: 1000, requestTimeoutMs: 100 },
    fetch: (input) => {
      const url = new URL(input);
      if (url.href === secondPage) return Response.json([release(repos[0], "v1"), release(repos[0], "v2")]);
      if (url.pathname === "/repos/me/alpha/releases") {
        return Response.json([release(repos[0], "v1"), release(repos[0], "draft", { draft: true })],
          { headers: { link: `<${secondPage}>; rel="next"` } });
      }
      expect(url.pathname).toBe("/repos/me/beta/releases");
      return Response.json([release(repos[1], "v3", { published_at: "2026-01-01T00:00:00Z" }),
        release(repos[1], "old", { published_at: "2025-04-01T00:00:00Z" }),
        release(repos[1], "next", { published_at: "2027-01-01T00:00:00.000Z" }),
        release(repos[1], "other", { author: { node_id: "other" } })]);
    },
  });
  const snapshot = { profile: { id: "me" }, repos, activities: [], artifacts: [],
    window: { start: "2026-01-01T00:00:00.000Z", end: "2027-01-01T00:00:00.000Z" } };
  await collectProjectExtras(client.lookup(), snapshot);
  expect(snapshot.artifacts.map(({ id }) => id)).toEqual(["v1", "v2", "v3"]);
  expect(summarizeActivity(snapshot)).toMatchObject({
    counts: { release_published: 3 },
    firstRelease: { date: "2026-01-01", repo: "me/beta", title: "v3", url: "https://github.com/me/beta/releases/tag/v3" },
  });
});
