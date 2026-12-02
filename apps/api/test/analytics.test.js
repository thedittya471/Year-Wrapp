import { expect, it } from "vitest";
import { parseTimeZone, summarizeActivity } from "../src/wrap/analytics.js";

it("ranks observed projects by distinct days and keeps calendar and author-date counts separate", () => {
  const a = (artifactId, repoId, occurredAt, kind = "commit_authored") => ({ artifactId, repoId, occurredAt, kind });
  const first = a("a", "z", "2026-03-07T04:00:00Z");
  const snapshot = {
    window: { start: "2026-01-01T00:00:00Z", end: "2027-01-01T00:00:00Z" },
    calendar: { contributions: 80, restrictedContributions: 12 },
    repos: [{ id: "z", fullName: "me/z", language: "JavaScript" }, { id: "a", fullName: "me/a", language: "CSS" }],
    artifacts: [{ id: "a", url: "https://github.com/me/z/commit/abc", title: "Start project" }, { id: "b", url: "https://github.com/me/a/commit/def" }],
    activities: [a("b", "a", "2026-03-08T04:00:00Z"), a("older", "z", "2025-12-31T04:00:00Z"), first, first, a("c", "z", "2026-03-09T04:00:00Z"),
      a("pr", "a", "2026-03-08T12:00:00Z", "pr_opened"), a("pr", "a", "2027-01-01T00:00:00Z", "pr_merged")],
  };
  const report = summarizeActivity(snapshot, "America/New_York");
  expect(report).toMatchObject({
    activeDays: 3, activeWeeks: 2, counts: { commit_authored: 3, pr_opened: 1 },
    firstCommit: { date: "2026-03-07", repo: "me/z", title: "Start project", url: "https://github.com/me/z/commit/abc" },
    languageCount: 2,
    topRepos: [{ name: "me/z", activeDays: 2 }, { name: "me/a", activeDays: 1 }],
    calendar: { contributions: 80, restrictedContributions: 12 },
    cadence: { longestStreak: 3, busiestMonth: 3, busiestMonthDays: 3 },
    rhythm: { commitDays: 3, nightDays: 3 },
  });
  expect(report.counts.pr_merged).toBeUndefined();
  expect(summarizeActivity(snapshot).rhythm).toBeUndefined();
  expect(parseTimeZone(["Asia/Kolkata"])).toBe(false);
  expect(parseTimeZone("Unavailable")).toBe(false);
  expect(parseTimeZone("Etc/UTC")).toBe("UTC");
});

it("counts a streak across months and picks the earliest month when active-day totals tie", () => {
  const snapshot = {
    window: { start: "2026-01-01T00:00:00Z", end: "2027-01-01T00:00:00Z" },
    repos: [],
    activities: ["02-02", "01-31", "02-01", "01-30", "02-01"].map((date, i) => ({
      artifactId: String(i), repoId: "r", kind: "issue_opened", occurredAt: `2026-${date}T04:00:00Z`,
    })),
  };
  expect(summarizeActivity(snapshot).cadence).toEqual({ longestStreak: 4, busiestMonth: 1, busiestMonthDays: 2,
    monthlyActiveDays: [2, 2, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] });
  expect(summarizeActivity({ ...snapshot, activities: [] }).cadence).toBeUndefined();
});
