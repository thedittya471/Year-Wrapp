import { describe, expect, it } from "vitest";
import { validateWrap } from "@wrap/contracts";
import { selectStory } from "../src/wrap/select-story.js";
import { histories, snapshotAt } from "./fixtures/histories.js";

const shuffled = (a) => [...a].reverse();
const shuffleSnapshot = (s) => ({ ...s, repos: shuffled(s.repos), artifacts: shuffled(s.artifacts), activities: shuffled(s.activities), origins: shuffled(s.origins), coverage: shuffled(s.coverage) });
const toWrap = (story) => ({
  username: "x", year: 2026, releasedYears: [2026], asOf: "2026-11-27", coverage: { state: "complete", label: "l" },
  route: story.route, scenes: story.scenes, cards: story.cards.map(({ id, title, proof, receiptIds }) => ({ id, title, proof, receiptIds })),
  defaultCardId: story.defaultCardId, receipts: story.receipts,
});
const rules = (story) => story.cards.map((c) => ({ ruleId: c.ruleId, evidence: c.evidence }));

describe("histories through the real selector", () => {
  for (const h of histories) {
    for (const [cutoff, want] of Object.entries(h.expected)) {
      it(`${h.name} @ ${cutoff}`, () => {
        const snap = snapshotAt(h, cutoff);
        const story = selectStory(snap);
        expect(story.route).toBe(want.route);
        expect(story.defaultCardId).toBe(want.defaultCard);
        expect(rules(story)).toEqual(want.cards);
        expect(selectStory(shuffleSnapshot(snap))).toEqual(story); // order independent
        const check = validateWrap(toWrap(story));
        expect(check.errors).toEqual([]);
      });
    }
  }
});

const history = (n) => histories.find((h) => h.name === n);

describe("scenes and claims", () => {
  it("September never reveals the October merge; November opens with it", () => {
    const sep = selectStory(snapshotAt(history("meera-builds"), "2026-09-30"));
    expect(JSON.stringify(sep)).not.toMatch(/October|Oct|docs-project|PR_meera|Made the Credits/);
    const nov = selectStory(snapshotAt(history("meera-builds"), "2026-11-28"));
    expect(nov.scenes[0].text).toMatch(/October 11.*merged/);
    expect(nov.scenes[0].receiptIds).toHaveLength(1);
    expect(nov.cards.map((c) => c.title)).toEqual(["Wait, I Made That?", "Made the Credits"]);
  });

  it("body scenes are chronological and every dated claim has a receipt", () => {
    const story = selectStory(snapshotAt(history("meera-builds"), "2026-11-28"));
    const body = story.scenes.slice(1, -1);
    expect(body.map((s) => s.text.split(":")[0])).toEqual(["July 12", "August 20", "October 11"]);
    for (const s of body) expect(s.receiptIds).toHaveLength(1);
    for (const r of story.receipts) expect(r.url).toMatch(/^https:\/\/github\.com\//);
  });

  it("no unsupported rankings, streaks, firsts, or jokes about missing days", () => {
    for (const h of histories) {
      for (const cutoff of Object.keys(h.expected)) {
        const story = selectStory(snapshotAt(h, cutoff));
        const text = JSON.stringify([story.scenes, story.cards]);
        expect(text, h.name).not.toMatch(/biggest|busiest|most|best|top \d|streak|first ever|first-ever|missed|empty room|nobody/i);
      }
    }
  });

  it("a single merge tells the Open Source story", () => {
    const s = selectStory(snapshotAt(history("cy-contributes"), "2026-11-28"));
    expect(s.cards[0].proof).toBe("Your pull request on acme/docs, an open-source project, was merged on October 9.");
  });

  it("quiet cases get different copy and only the old-project one carries a receipt", () => {
    const [nia, omar, lee] = ["new-user-nia", "old-repo-omar", "limited-lee"].map((n) => selectStory(snapshotAt(history(n), "2026-11-28")));
    expect(new Set([nia.scenes[0].text, omar.scenes[0].text, lee.scenes[0].text]).size).toBe(3);
    expect(omar.receipts).toHaveLength(1);
    expect(nia.receipts).toHaveLength(0);
    expect(lee.scenes[0].text).toMatch(/private or couldn't be checked/);
    expect(nia.scenes[0].text).toMatch(/new/);
  });

  it("a quiet profile with complete coverage and no old project gets a neutral scene and no cards", () => {
    const snap = { ...snapshotAt(history("old-repo-omar"), "2026-11-28"), origins: [] };
    const s = selectStory(snap);
    expect(s).toMatchObject({ route: "quiet", cards: [], defaultCardId: null });
    expect(validateWrap(toWrap(s)).ok).toBe(true);
  });
});

describe("route tie-breaks", () => {
  const base = () => structuredClone(snapshotAt(history("meera-builds"), "2026-11-28"));
  const withoutBuilder = (s, ...keep) => ({ ...s, activities: s.activities.filter((a) => keep.includes(a.artifactId)) });

  it("an equal-score tie goes to the verified upstream merge", () => {
    // builder: 1 date (Jul 12 commit), open source: 1 date (Oct 11 merge)
    const s = base();
    const snap = { ...s, activities: s.activities.filter((a) => a.artifactId === "C_m1" || a.kind === "pr_merged") };
    const story = selectStory(snap);
    expect(story.route).toBe("open-source");
    expect(story.defaultCardId).toBe("made-the-credits");
  });

  it("an equal tie without a merge goes to the documented project change", () => {
    const s = base();
    // builder: Jul 12 + Aug 20 (wait). open source: two opened PRs on two other dates, none merged.
    const prA = { ...s.artifacts.find((a) => a.id === "PR_meera"), id: "PR_a", mergedAt: null, closedAt: null, state: "open" };
    const prB = { ...prA, id: "PR_b" };
    const snap = { ...s, artifacts: [...s.artifacts, prA, prB], activities: [
      ...s.activities.filter((a) => a.kind === "commit_authored"),
      { artifactId: "PR_a", repoId: "R_mdocs", kind: "pr_opened", occurredAt: "2026-09-01T00:00:00Z", subjectId: "U_meera" },
      { artifactId: "PR_b", repoId: "R_mdocs", kind: "pr_opened", occurredAt: "2026-09-02T00:00:00Z", subjectId: "U_meera" }] };
    const story = selectStory(snap);
    expect(story.route).toBe("builder");
    expect(story.cards.map((c) => c.id)).toEqual(["wait-i-made-that", "pov-you-hit-send"]);
  });

  it("more distinct active dates wins the route", () => {
    const s = base();
    const prs = ["a", "b", "c"].map((k, n) => ({ ...s.artifacts.find((a) => a.id === "PR_meera"), id: `PR_${k}`, mergedAt: `2026-0${n + 3}-01T00:00:00Z` }));
    const snap = { ...s, artifacts: [...s.artifacts, ...prs], activities: [...s.activities.filter((a) => a.kind === "commit_authored"),
      ...prs.map((p) => ({ artifactId: p.id, repoId: "R_mdocs", kind: "pr_merged", occurredAt: p.mergedAt, subjectId: "U_meera" }))] };
    expect(selectStory(snap).route).toBe("open-source");
  });

  it("a closed-unmerged PR earns the opened card; a draft does not", () => {
    const s = base();
    const closed = { ...s.artifacts.find((a) => a.id === "PR_meera"), mergedAt: null, state: "closed" };
    const only = (extra) => ({ ...withoutBuilder(s, "PR_meera"), artifacts: [{ ...closed, ...extra }, ...s.artifacts.filter((a) => a.id !== "PR_meera")],
      activities: s.activities.filter((a) => a.kind === "pr_opened") });
    expect(selectStory(only({})).defaultCardId).toBe("pov-you-hit-send");
    expect(selectStory(only({ draft: true })).route).toBe("quiet");
  });

  it("an unknown license keeps public-collaboration wording", () => {
    const s = base();
    const snap = { ...s, repos: s.repos.map((r) => (r.id === "R_mdocs" ? { ...r, license: null } : r)), activities: s.activities.filter((a) => a.kind === "pr_merged") };
    expect(selectStory(snap).cards[0].proof).toMatch(/a public project/);
  });

  it("a review on a licensed repo earns Second Pair of Eyes", () => {
    const s = base();
    const snap = { ...s, artifacts: [...s.artifacts, { id: "RV_1", kind: "review", repoId: "R_mdocs", actorId: "U_meera", url: "https://github.com/example/docs-project/pull/9#r1", title: "Review on x" }],
      activities: [{ artifactId: "RV_1", repoId: "R_mdocs", kind: "review_submitted", occurredAt: "2026-05-02T00:00:00Z", subjectId: "U_meera" }] };
    const story = selectStory(snap);
    expect(story.defaultCardId).toBe("second-pair-of-eyes");
    expect(story.route).toBe("open-source");
  });
});

describe("setup-only repo", () => {
  const setup = () => {
    const s = snapshotAt(history("ada-returns"), "2026-11-28");
    return { ...s, artifacts: s.artifacts.filter((a) => a.kind === "repo"), activities: s.activities.filter((a) => a.kind === "repo_created") };
  };
  it("earns Repo on Standby when the commit source completed", () => {
    expect(selectStory(setup())).toMatchObject({ route: "builder", defaultCardId: "repo-on-standby" });
  });
  it("does not claim setup-only when the commit source is incomplete", () => {
    const s = setup();
    const story = selectStory({ ...s, coverage: s.coverage.map((c) => (c.source === "projects" ? { ...c, state: "incomplete", reason: "page_cap" } : c)) });
    expect(story.defaultCardId).toBe("quiet-window");
  });
});

describe("partial lookup", () => {
  it("one strong artifact still gets a factual card, with no ranking claims", () => {
    const s = snapshotAt(history("cy-contributes"), "2026-11-28");
    const snap = { ...s, coverage: s.coverage.map((c) => (c.source === "projects" ? { source: "projects", state: "incomplete", reason: "page_cap" } : c)),
      activities: s.activities.filter((a) => a.kind === "pr_merged") };
    const story = selectStory(snap);
    expect(story.defaultCardId).toBe("made-the-credits");
    expect(story.receipts).toHaveLength(1);
  });

  it("a partial profile with no artifacts gets the quiet window, not an empty-year claim", () => {
    const s = snapshotAt(history("old-repo-omar"), "2026-11-28");
    const story = selectStory({ ...s, coverage: [{ source: "projects", state: "incomplete", reason: "deadline" }] });
    expect(story.defaultCardId).toBe("quiet-window");
  });
});

describe("repeatability", () => {
  it("the same snapshot gives the same default title every time", () => {
    for (const h of histories) {
      const snap = snapshotAt(h, "2026-11-28");
      expect(selectStory(snap).defaultCardId).toBe(selectStory(structuredClone(snap)).defaultCardId);
    }
  });
});
