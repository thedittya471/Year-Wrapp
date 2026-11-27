import { describe, expect, it } from "vitest";
import { activeDates, buildSnapshot, isComplete, RULES_VERSION, SCOPE_VERSION } from "../src/wrap/snapshot.js";

const WINDOW = { start: "2026-01-01T00:00:00.000Z", end: "2026-11-28T00:00:00.000Z" };
const profile = { id: "U_me", login: "me", createdAt: "2020-01-01T00:00:00Z", url: "u" };
const repo = (id, license = null) => ({ id, ownerId: "U_me", fullName: `me/${id}`, url: "u", visibility: "public", fork: false, license, createdAt: "2026-02-01T00:00:00Z" });
const act = (artifactId, kind, occurredAt, repoId = "R1") => ({ artifactId, repoId, kind, occurredAt, subjectId: "U_me" });
const art = (id, kind = "commit", extra = {}) => ({ id, kind, repoId: "R1", actorId: "U_me", url: "u", title: id, ...extra });
const done = (...sources) => sources.map((source) => ({ source, state: "complete" }));

const discovery = { profile, restricted: false, repos: [repo("R1")], coverage: done("profile", "discovery", "owned_repos") };
const projects = () => ({
  artifacts: [art("c1"), art("c2"), art("late"), art("edge-in"), art("repo1", "repo")],
  activities: [act("c2", "commit_authored", "2026-05-02T10:00:00Z"), act("c1", "commit_authored", "2026-05-01T10:00:00Z"),
    act("late", "commit_authored", "2026-11-28T00:00:00.000Z"), act("edge-in", "commit_authored", "2026-01-01T00:00:00.000Z"),
    act("repo1", "repo_created", "2026-05-01T09:00:00Z")],
  origins: [{ artifactId: "old", repoId: "R0", kind: "repo_created", occurredAt: "2024-01-01T00:00:00Z" }, { artifactId: "bad", repoId: "R0", kind: "repo_created", occurredAt: "2026-06-01T00:00:00Z" }],
  coverage: done("projects"),
});
const pr = { id: "PR1", kind: "pr", repoId: "R2", actorId: "U_me", url: "u", title: "t", openedAt: "2026-10-04T00:00:00Z", mergedAt: "2026-11-30T00:00:00Z", closedAt: "2026-11-30T00:00:00Z", state: "merged" };
const collaboration = () => ({
  artifacts: [pr, art("c1")], // c1 also reported here: overlapping source
  activities: [act("PR1", "pr_opened", "2026-10-04T00:00:00Z", "R2"), act("PR1", "pr_merged", "2026-11-30T00:00:00Z", "R2"), act("c1", "commit_authored", "2026-05-01T10:00:00Z")],
  repos: [repo("R1", "MIT"), { ...repo("R2"), ownerId: "U_up" }],
  coverage: done("collaboration"),
});
const build = (over = {}) => buildSnapshot({ year: 2026, window: WINDOW, collectedAt: "2026-11-28T10:00:00Z", discovery, projects: projects(), collaboration: collaboration(), ...over });
const shuffled = (a) => [...a].reverse();

describe("buildSnapshot", () => {
  it("combines overlapping sources into unique, sorted records", () => {
    const s = build();
    expect(s.activities.map((a) => `${a.artifactId}:${a.kind}`)).toEqual(
      ["edge-in:commit_authored", "repo1:repo_created", "c1:commit_authored", "c2:commit_authored", "PR1:pr_opened"]);
    expect(s.artifacts.map((a) => a.id)).toEqual(["PR1", "c1", "c2", "edge-in", "repo1"]);
    expect(s.scopeVersion).toBe(SCOPE_VERSION);
    expect(s.rulesVersion).toBe(RULES_VERSION);
    expect(s.repos.find((r) => r.id === "R1").license).toBe("MIT"); // later source fills the license
  });

  it("includes the start boundary, excludes the upper bound, and an out-of-window merge does not leak", () => {
    const s = build();
    const ids = s.activities.map((a) => a.artifactId);
    expect(ids).toContain("edge-in");
    expect(ids).not.toContain("late");
    expect(s.activities.some((a) => a.kind === "pr_merged")).toBe(false);
    expect(s.artifacts.find((a) => a.id === "PR1")).toMatchObject({ mergedAt: null, closedAt: null, state: "open" });
  });

  it("origins stay separate flashbacks, strictly before the window", () => {
    const s = build();
    expect(s.origins.map((o) => o.artifactId)).toEqual(["old"]);
    expect(s.activities.some((a) => a.artifactId === "old")).toBe(false);
  });

  it("equivalent evidence in shuffled order gives an identical snapshot", () => {
    const p = projects();
    const c = collaboration();
    const a = build();
    const b = buildSnapshot({
      year: 2026, window: WINDOW, collectedAt: "2026-11-28T10:00:00Z",
      discovery: { ...discovery, repos: shuffled(discovery.repos) },
      projects: { ...p, artifacts: shuffled(p.artifacts), activities: shuffled(p.activities), origins: shuffled(p.origins) },
      collaboration: { ...c, artifacts: shuffled(c.artifacts), activities: shuffled(c.activities), repos: shuffled(c.repos) },
    });
    expect(b).toEqual(a);
  });

  it("counts and unique receipts are consistent", () => {
    const s = build();
    expect(new Set(s.artifacts.map((a) => a.id)).size).toBe(s.artifacts.length);
    expect(s.activities.filter((a) => a.kind === "commit_authored")).toHaveLength(3);
    expect(activeDates(s)).toEqual(["2026-01-01", "2026-05-01", "2026-05-02", "2026-10-04"]);
  });

  it("a failed collector keeps other sources' positives and is unknown in coverage", () => {
    const s = build({ projects: { failed: "unavailable" } });
    expect(s.activities.some((a) => a.kind === "pr_opened")).toBe(true);
    expect(s.coverage.find((c) => c.source === "projects")).toEqual({ source: "projects", state: "unknown", reason: "unavailable" });
    expect(isComplete(s)).toBe(false);
  });

  it("a failed collector with zero usable items elsewhere is still not a complete empty year", () => {
    const s = build({ projects: { failed: "deadline" }, collaboration: undefined });
    expect(s.activities).toEqual([]);
    expect(isComplete(s)).toBe(false);
    expect(s.coverage.find((c) => c.source === "collaboration")).toMatchObject({ state: "unknown", reason: "not_collected" });
  });

  it("an incomplete source carries its reason forward", () => {
    const p = projects();
    p.coverage = [{ source: "projects", state: "incomplete", reason: "page_cap", repoIds: ["R1"] }];
    const s = build({ projects: p });
    expect(s.coverage.find((c) => c.source === "projects")).toMatchObject({ state: "incomplete", reason: "page_cap" });
    expect(isComplete(s)).toBe(false);
  });

  it("all sources complete with zero items is a complete empty year", () => {
    const s = build({ projects: { artifacts: [], activities: [], origins: [], coverage: done("projects") }, collaboration: { artifacts: [], activities: [], repos: [], coverage: done("collaboration") } });
    expect(s.activities).toEqual([]);
    expect(isComplete(s)).toBe(true);
  });

  it("coverage always lists every source in a fixed order", () => {
    expect(build().coverage.map((c) => c.source)).toEqual(["profile", "discovery", "owned_repos", "projects", "collaboration"]);
  });
});
