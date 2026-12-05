import { expect, it } from "vitest";
import { createFakeGithub, demoDateFor } from "../../../tests/e2e/fake-github.js";
import { GITHUB_LIMITS, STORE_LIMITS } from "../src/config.js";
import { createGithubClient } from "../src/github/client.js";
import { createMemoryStore } from "../src/wrap/cache.js";
import { createWrapService } from "../src/wrap/service.js";
import { RULES_VERSION, SCOPE_VERSION } from "../src/wrap/snapshot.js";
import { computeWindow } from "../src/wrap/window.js";

it("rebuilds a stored wrap made under older rules", async () => {
  const viewedAt = demoDateFor("meera-desktop");
  const store = createMemoryStore({ max: 10 });
  const old = { wrap: { username: "meera-desktop", asOf: "2026-11-27", archetypes: { main: { title: "Old", proof: "Old rules." } } }, complete: true };
  store.save("meera-desktop|2026|recap|UTC", old, { scopeVersion: SCOPE_VERSION, rulesVersion: RULES_VERSION - 1 });
  const logs = [];
  const service = createWrapService({ store, config: { github: GITHUB_LIMITS, store: STORE_LIMITS, releasedYears: [2026] }, log: (e) => logs.push(e),
    github: createGithubClient({ token: "t", fetch: createFakeGithub(undefined, viewedAt).fetch, limits: GITHUB_LIMITS }) });
  const out = await service.getWrap({ username: "meera-desktop", year: 2026, recap: true, timeZone: "UTC", window: computeWindow(2026, new Date(viewedAt)), viewedAt });
  expect(out.body.archetypes.main.title).toBe("Refactor Addict");
  expect(logs.at(-1)).toMatchObject({ source: "github", refresh: "new_rules" });
  expect(store.get("meera-desktop|2026|recap|UTC")).toMatchObject({ rulesVersion: RULES_VERSION, asOf: "2026-11-27" });
});
