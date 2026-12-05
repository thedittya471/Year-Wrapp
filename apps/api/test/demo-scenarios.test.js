import { expect, it } from "vitest";
import { createFakeGithub, demoDateFor } from "../../../tests/e2e/fake-github.js";
import { GITHUB_LIMITS, STORE_LIMITS } from "../src/config.js";
import { createGithubClient } from "../src/github/client.js";
import { createMemoryStore } from "../src/wrap/cache.js";
import { createWrapService } from "../src/wrap/service.js";
import { computeWindow } from "../src/wrap/window.js";

async function demo(username, viewedAt = demoDateFor(username)) {
  const fake = createFakeGithub(undefined, viewedAt);
  const service = createWrapService({
    github: createGithubClient({ token: "fixture-token", fetch: fake.fetch, limits: GITHUB_LIMITS }),
    store: createMemoryStore({ max: STORE_LIMITS.memoryMax }),
    config: { github: GITHUB_LIMITS, store: STORE_LIMITS, releasedYears: [2026] },
  });
  const response = await service.getWrap({ username, year: 2026, window: computeWindow(2026, new Date(viewedAt)), viewedAt });
  expect(response.status).toBe(200);
  return response.body;
}

it.each(Object.entries({
  "sept-builder": /Krazy progress/,
  "sept-upstream": /Same crew again/,
  "october-first-pr": /Lessgoo/,
  "great-october": /addicted to open source/,
  "roast-october": /Ghee khatam/,
  "dry-october": /pretty dry October/,
  "october-builder": /October was your month/,
  "one-upstream": /was merged/,
  "december-closer": /another chapter in December/,
  "january-empty": /spider’s already clocked in/,
  "december-empty": /spider got promoted/,
  "quiet-dev": /no public activity yet/,
  "one-commit": /Improve campus map/,
  "last-save": /older project is still saved/,
  "week-by-week": /showing up a habit/,
  "one-frame": /you okay, baccha/,
  comeback: /another season/,
  "starter-readme": /README didn’t/,
  "side-quests": /Side Quest Had Lore/,
  "release-ready": /Version one exists/,
  "first-pr": /Lessgoo/,
  "closed-pr": /The PR closed/,
  "review-buddy": /second pair of eyes/i,
  "issue-scout": /problem on the board/,
  "lights-on": /kept the lights on/,
}))("%s exercises its intended scene through the API service", async (username, pattern) => {
  const wrap = await demo(username);
  expect(JSON.stringify(wrap.scenes)).toMatch(pattern);
  if (username === "one-commit") expect(wrap.activity.languages).toEqual([{ name: "TypeScript", repositories: 1 }]);
});

it("provides both halves of the spider return demo", async () => {
  const empty = await demo("spider-return", "2026-01-24T12:00:00Z");
  expect(empty.scenes[0].emptyWorkshop).toBe(true);
  const later = await demo("spider-return");
  expect(later.activity.counts.repo_created).toBe(1);
});
