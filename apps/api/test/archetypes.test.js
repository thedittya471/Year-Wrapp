import { expect, it } from "vitest";
import { describeArchetype } from "../src/wrap/catalog.js";
import { summarizeActivity } from "../src/wrap/analytics.js";

const snapshot = (days, shape) => ({
  profile: { id: "me" },
  window: { start: "2026-01-01T00:00:00Z", end: "2027-01-01T00:00:00Z" },
  repos: [0, 1, 2].map((id) => ({ id, fullName: `example/repo-${id}`, ownerId: "other" })),
  activities: Array.from({ length: days }, (_, i) => ({
    artifactId: String(i), repoId: shape === "spread" ? i % 3 : 0,
    kind: shape === "collaboration" ? "pr_merged" : "commit_authored",
    occurredAt: new Date(Date.UTC(2026, 0, 5 + i * 7, 23)).toISOString(),
  })),
});
const describe = (days, shape, tz) => {
  const input = snapshot(days, shape);
  return describeArchetype(input, summarizeActivity(input, tz));
};

it("gives equal activity totals different archetypes based on patterns", () => {
  expect(describe(12, "focused").main.title).toBe("The Steady Builder");
  expect(describe(12, "spread").main.title).toBe("The Explorer");
  expect(describe(12, "collaboration").main.title).toBe("The Collaborator");
});

it("uses distinct weeks for tiers and requires a time zone and enough commit days for Night Owl", () => {
  expect(describe(7)).toEqual({});
  expect(describe(8).tier.title).toBe("Bronze Consistency");
  expect(describe(16).tier.title).toBe("Silver Consistency");
  expect(describe(32).tier.title).toBe("Gold Consistency");
  expect(describe(12).bonus).toBeUndefined();
  expect(describe(11, "focused", "UTC").bonus).toBeUndefined();
  expect(describe(12, "focused", "UTC").bonus.title).toBe("Night Owl");
  expect(describe(12, "focused", "America/New_York").bonus).toBeUndefined();
});
