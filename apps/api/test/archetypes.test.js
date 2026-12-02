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

it("gives spread-out builders the consistency badge and still recognizes collaborators", () => {
  expect(describe(12, "focused").main.title).toBe("The Steady Builder");
  expect(describe(12, "spread").main.title).toBe("The Steady Builder");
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

const addCommits = (input, count, occurredAt, repoId) => {
  const offset = input.activities.length;
  input.activities.push(...Array.from({ length: count }, (_, i) => ({
    artifactId: `extra-${offset + i}`, kind: "commit_authored", repoId, occurredAt,
  })));
};

it.each([[9, false], [10, true], [15, true], [16, false]])("checks the Vibe Coder boundary at %i commits on a UTC day", (count, qualifies) => {
  const input = snapshot(0);
  addCommits(input, count, "2026-02-04T10:00:00.000Z", 0);
  const { main } = describeArchetype(input, summarizeActivity(input));
  expect(main?.title).toBe(qualifies ? "Vibe Coder" : undefined);
  if (qualifies) expect(main.proof).toBe("I just know it");
});

it("requires more than 100 commits in each of at least two repositories for Commit Spammer", () => {
  const input = snapshot(0);
  addCommits(input, 400, "2026-02-04T10:00:00.000Z", 0);
  addCommits(input, 59, "2026-02-05T10:00:00.000Z", 1);
  expect(describeArchetype(input, summarizeActivity(input)).main).toBeUndefined();
  addCommits(input, 41, "2026-02-05T10:00:00.000Z", 1);
  expect(describeArchetype(input, summarizeActivity(input)).main).toBeUndefined();
  addCommits(input, 1, "2026-02-05T10:00:00.000Z", 1);
  addCommits(input, 1, "2026-02-06T10:00:00.000Z", 2);
  expect(describeArchetype(input, summarizeActivity(input)).main).toEqual({
    title: "Commit Spammer", proof: "You authored more than 100 observed commits in each of 2 repositories.",
  });
});

it("awards Vibe Coder for AI attribution only in the newest owned project in the recap", () => {
  const input = snapshot(0);
  input.repos = input.repos.map((repo, index) => ({ ...repo, ownerId: "me", createdAt: [
    "2026-01-01T00:00:00Z", "2026-02-01T00:00:00Z", "2027-01-01T00:00:00Z",
  ][index] }));
  addCommits(input, 1, "2026-03-04T10:00:00.000Z", 0);
  addCommits(input, 1, "2026-03-05T10:00:00.000Z", 1);
  input.artifacts = input.activities.map(({ artifactId: id, repoId }) => ({ id, kind: "commit", repoId, aiCoauthor: repoId === 0 }));
  expect(describeArchetype(input, summarizeActivity(input)).main).toBeUndefined();
  input.artifacts[1].aiCoauthor = true;
  expect(describeArchetype(input, summarizeActivity(input)).main).toEqual({
    title: "Vibe Coder", proof: "I just know it",
  });
});

it("keeps five badges and prioritizes the new earned archetypes", () => {
  const input = snapshot(12, "spread");
  input.activities.push(...input.activities.slice(0, 4).map((activity) => ({ ...activity, kind: "pr_merged" })));
  addCommits(input, 9, input.activities[0].occurredAt, 0);
  addCommits(input, 101, input.activities[1].occurredAt, 1);
  addCommits(input, 101, input.activities[2].occurredAt, 2);
  const { main, additional, bonus, tier } = describeArchetype(input, summarizeActivity(input, "UTC"));
  expect([main, ...additional, bonus, tier].map(({ title }) => title)).toEqual([
    "Vibe Coder", "Commit Spammer", "The Collaborator", "Night Owl", "Bronze Consistency",
  ]);
});
