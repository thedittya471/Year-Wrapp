import { expect, it } from "vitest";
import { describeArchetype } from "../src/wrap/catalog.js";
import { commitThemes, parseArchetypeThresholds, qualifyArchetypes, UNDEFINED_ARCHETYPE } from "../src/wrap/archetypes.js";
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

it("keeps consistency levels on Steady Builder and awards the legacy late-night rule as Midnight Menace", () => {
  expect(describe(7)).toEqual({ main: UNDEFINED_ARCHETYPE });
  expect(describe(8).main).toEqual({ title: "The Steady Builder", proof: "Bronze consistency across 8 observed active weeks." });
  expect(describe(16).main.proof).toBe("Silver consistency across 16 observed active weeks.");
  expect(describe(32)).toEqual({ main: { title: "The Steady Builder", proof: "Gold consistency across 32 observed active weeks." } });
  expect(describe(12).main.title).toBe("The Steady Builder");
  expect(describe(11, "focused", "UTC").main.title).toBe("The Steady Builder");
  expect(describe(12, "focused", "UTC").main.title).toBe("Midnight Menace");
  expect(describe(12, "focused", "America/New_York").main.title).toBe("The Steady Builder");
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
  expect(main?.title).toBe(qualifies ? "Vibe Coder" : "The Undefined");
  if (qualifies) expect(main.proof).toBe("I just know it");
});

it("requires more than 100 commits in each of at least two repositories for Commit Spammer", () => {
  const input = snapshot(0);
  addCommits(input, 400, "2026-02-04T10:00:00.000Z", 0);
  addCommits(input, 59, "2026-02-05T10:00:00.000Z", 1);
  expect(describeArchetype(input, summarizeActivity(input)).main).toEqual(UNDEFINED_ARCHETYPE);
  addCommits(input, 41, "2026-02-05T10:00:00.000Z", 1);
  expect(describeArchetype(input, summarizeActivity(input)).main).toEqual(UNDEFINED_ARCHETYPE);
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
  expect(describeArchetype(input, summarizeActivity(input)).main).toEqual(UNDEFINED_ARCHETYPE);
  input.artifacts[1].aiCoauthor = true;
  expect(describeArchetype(input, summarizeActivity(input)).main).toEqual({
    title: "Vibe Coder", proof: "I just know it",
  });
});

it("ranks the merged archetypes in a single list of up to five", () => {
  const input = snapshot(12, "spread");
  input.activities.push(...input.activities.slice(0, 4).map((activity) => ({ ...activity, kind: "pr_merged" })));
  addCommits(input, 9, input.activities[0].occurredAt, 0);
  addCommits(input, 101, input.activities[1].occurredAt, 1);
  addCommits(input, 101, input.activities[2].occurredAt, 2);
  const { main, additional } = describeArchetype(input, summarizeActivity(input, "UTC"));
  expect([main, ...additional].map(({ title }) => title)).toEqual([
    "Midnight Menace", "Vibe Coder", "Commit Spammer", "The Collaborator", "The Steady Builder",
  ]);
});

function completeSnapshot() {
  return {
    ...snapshot(0), artifacts: [],
    coverage: ["projects", "discovery", "owned_repos", "collaboration"].map((source) => ({ source, state: "complete" })),
  };
}

it("emits Midnight Menace only once when both late-night rules qualify", () => {
  const input = completeSnapshot();
  for (let day = 1; day <= 12; day++) addCommits(input, 5, new Date(Date.UTC(2026, 5, day, 1)).toISOString(), 0);
  const result = describeArchetype(input, summarizeActivity(input, "UTC"), { timeZone: "UTC" });
  expect(result.main).toMatchObject({ title: "Midnight Menace", proof: expect.stringContaining("60 of 60") });
  expect(result.additional).toBeUndefined();
});
const qualified = (input, timeZone) => qualifyArchetypes(input, summarizeActivity(input), timeZone);
const titles = (matches) => matches.map(({ badge }) => badge.title);

it("qualifies Midnight Menace and Weekend Warrior using local timestamps and distinct weekends", () => {
  const input = completeSnapshot();
  for (let i = 0; i < 8; i++) {
    addCommits(input, 4, new Date(Date.UTC(2026, 0, 2 + 7 * i, 20)).toISOString(), 0);
  }
  addCommits(input, 18, "2026-03-02T10:00:00Z", 0);
  expect(titles(qualified(input, "Asia/Kolkata"))).toEqual(["Midnight Menace", "Weekend Warrior"]);
  expect(qualified(input, "UTC")).toEqual([]);
  expect(qualified(input)).toEqual([]);
});

it("counts inactivity only among old unarchived projects with verified release coverage", () => {
  const input = completeSnapshot();
  input.repos = Array.from({ length: 13 }, (_, id) => ({ id, ownerId: "me", archived: id === 11, fork: id === 12,
    createdAt: id === 10 ? "2026-12-01T00:00:00Z" : "2026-03-01T00:00:00Z",
    pushedAt: id < 6 ? null : "2026-12-01T00:00:00Z", updatedAt: id < 6 ? "2026-04-01T00:00:00Z" : "2026-12-01T00:00:00Z" }));
  expect(qualified(input)).toEqual([]);
  input.archetypeEvidence = { unreleasedRepos: new Set([0, 1, 2, 3, 4, 5]) };
  expect(qualified(input)[0]?.badge).toMatchObject({ title: "Repo Gravekeeper", tagline: "A few projects went quiet.",
    proof: expect.stringContaining("6 of 10") });
  input.archetypeEvidence.unreleasedRepos.delete(5);
  expect(qualified(input)).toEqual([]);
  input.archetypeEvidence.unreleasedRepos.add(5);
  delete input.repos[0].pushedAt;
  expect(qualified(input)).toEqual([]);
});

it("requires verified merges by the user and a known authored PR count", () => {
  const input = completeSnapshot();
  input.archetypeEvidence = { merges: { total: 30, others: 10, authored: 21, complete: true } };
  expect(qualified(input)).toEqual([]);
  input.archetypeEvidence.merges.authored = 20;
  expect(titles(qualified(input))).toEqual(["Merge Merchant"]);
  delete input.archetypeEvidence.merges.authored;
  expect(qualified(input)).toEqual([]);
});

it("recognizes refactoring and bug fixes once per commit and skips incomplete message evidence", () => {
  const input = completeSnapshot();
  addCommits(input, 50, "2026-06-01T10:00:00Z", 0);
  input.artifacts = input.activities.map(({ artifactId: id }, i) => ({ id, themes: commitThemes(i < 15 ? "REFACTOR cleanup\n\nFIX a regression" : i < 20 ? "Hotfix a bug" : "Prefix then subtraction") }));
  expect(titles(qualified(input))).toEqual(["Refactor Addict", "Bug Necromancer"]);
  input.artifacts.pop();
  expect(qualified(input)).toEqual([]);
});

it("uses changed-file measures for Stack Hopper, The Architect, and The Silent Assassin", () => {
  const input = completeSnapshot();
  addCommits(input, 50, "2026-06-01T10:00:00Z", 0);
  const changes = { languages: new Map([["JavaScript", 50], ["Python", 20], ["Rust", 15], ["Go", 10], ["Java", 5]]),
    repoCount: 3, architectureCommits: 15, categories: 3, commitSizes: Array(20).fill(250), activeMonths: 3, totalLines: 5000, median: 250 };
  input.archetypeEvidence = { changes };
  expect(titles(qualified(input))).toEqual(["Stack Hopper", "The Architect", "The Silent Assassin"]);
  changes.languages = new Map([["JavaScript", 85], ["Python", 15]]);
  changes.categories = 2;
  changes.median = 149;
  expect(titles(qualified(input))).toEqual(["One-Trick Pony"]);
  input.coverage[0].state = "incomplete";
  expect(qualified(input)).toEqual([]);
});

it("applies configurable thresholds and puts stronger evidence ahead of a legacy archetype", () => {
  const input = completeSnapshot();
  addCommits(input, 12, "2026-06-01T01:00:00Z", 0);
  const thresholds = parseArchetypeThresholds('{"midnight":{"commits":6}}');
  const result = describeArchetype(input, summarizeActivity(input), { timeZone: "UTC", thresholds });
  expect(result.main).toMatchObject({ title: "Midnight Menace", confidence: 100 });
  expect(result.additional.map(({ title }) => title)).toEqual(["Vibe Coder"]);
  expect(() => parseArchetypeThresholds('{"midnight":{"ratio":2}}')).toThrow();
});
