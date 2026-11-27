import { describe, expect, it } from "vitest";
import { CUTOFFS, histories, snapshotAt } from "./histories.js";

const byName = (n) => histories.find((h) => h.name === n);
const commits = (h) => h.snapshot.activities.filter((a) => a.kind === "commit_authored").length;

describe("histories", () => {
  it("the three main examples have equal commit counts", () => {
    expect(["ada-returns", "bo-explores", "cy-contributes"].map((n) => commits(byName(n)))).toEqual([3, 3, 3]);
  });

  it("every reference resolves to an artifact and repo", () => {
    for (const h of histories) {
      const { artifacts, activities, repos, origins, profile } = h.snapshot;
      const artifactIds = new Set([...artifacts.map((a) => a.id), ...origins.map((o) => o.artifactId)]);
      const repoIds = new Set(repos.map((r) => r.id));
      const ids = [...artifacts.map((a) => a.id)];
      expect(new Set(ids).size, h.name).toBe(ids.length);
      for (const a of activities) {
        expect(artifactIds.has(a.artifactId), `${h.name} ${a.artifactId}`).toBe(true);
        expect(repoIds.has(a.repoId), `${h.name} ${a.repoId}`).toBe(true);
        expect(a.subjectId).toBe(profile.id);
      }
      for (const exp of Object.values(h.expected)) {
        for (const c of exp.cards) for (const id of c.evidence) expect(artifactIds.has(id), `${h.name} ${id}`).toBe(true);
        expect(exp.cards[0].ruleId).toBe(exp.defaultCard);
      }
    }
  });

  it("main examples end differently", () => {
    const ends = ["ada-returns", "bo-explores", "cy-contributes"].map((n) => byName(n).expected[CUTOFFS.NOV].defaultCard);
    expect(new Set(ends).size).toBe(3);
    const quiet = ["new-user-nia", "old-repo-omar", "limited-lee"].map((n) => byName(n).expected[CUTOFFS.NOV].defaultCard);
    expect(new Set(quiet).size).toBe(3);
  });

  it("the September view contains no October fact", () => {
    const h = byName("meera-builds");
    const sep = snapshotAt(h, CUTOFFS.SEP);
    expect(JSON.stringify(sep)).not.toMatch(/2026-1[0-2]|PR_meera/);
    const october = new Set(h.snapshot.activities.filter((a) => a.occurredAt >= "2026-10").map((a) => a.artifactId));
    for (const c of h.expected[CUTOFFS.SEP].cards) for (const id of c.evidence) expect(october.has(id)).toBe(false);
    expect(h.expected[CUTOFFS.SEP].cards.map((c) => c.ruleId)).not.toContain("made-the-credits");
  });

  it("a PR opened before the cutoff does not leak its later merge", () => {
    const s = snapshotAt(byName("cy-contributes"), "2026-10-05");
    const pr = s.artifacts.find((a) => a.id === "PR_cy");
    expect(pr.mergedAt).toBeNull();
    expect(s.activities.some((a) => a.kind === "pr_merged")).toBe(false);
  });

  it("quiet cases differ by cause: new account, old project, limited visibility", () => {
    expect(byName("new-user-nia").snapshot.profile.createdAt).toMatch(/^2026/);
    expect(byName("old-repo-omar").snapshot.origins).toHaveLength(1);
    expect(byName("limited-lee").snapshot.restricted).toBe(true);
  });
});
