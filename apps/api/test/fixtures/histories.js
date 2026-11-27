// Hand-authored fictional evidence records (internal snapshots, NOT public responses).
// Snapshot shape = plan section 6: profile, repos, artifacts, activities, origins, coverage.
// `origins` are pre-year artifacts kept only as flashbacks; they never count toward year totals.
// `expected[cutoff]` is what the story selector (task 2.8) must produce for that viewing cutoff.

const P = (id, login, createdAt) => ({ id, login, createdAt, url: `https://github.com/${login}` });
const repo = (id, ownerId, fullName, createdAt, extra = {}) => ({
  id, ownerId, fullName, url: `https://github.com/${fullName}`, fork: false, license: null, createdAt, ...extra,
});
const art = (id, kind, repoId, actorId, url, title, extra = {}) => ({ id, kind, repoId, actorId, url, title, ...extra });
const act = (artifactId, repoId, kind, occurredAt, subjectId) => ({ artifactId, repoId, kind, occurredAt, subjectId });
const complete = ["profile", "discovery", "projects", "collaboration"].map((source) => ({ source, state: "complete" }));
const commit = (n, repoId, userId, fullName, at, title) => ({
  artifact: art(`C_${n}`, "commit", repoId, userId, `https://github.com/${fullName}/commit/${n}`, title),
  activity: act(`C_${n}`, repoId, "commit_authored", at, userId),
});

function history(name, profile, repos, items, extra = {}) {
  return {
    name,
    snapshot: {
      profile, year: 2026, repos,
      artifacts: items.map((i) => i.artifact),
      activities: items.flatMap((i) => i.activities ?? [i.activity]),
      origins: extra.origins ?? [],
      coverage: extra.coverage ?? complete,
      restricted: extra.restricted ?? false,
    },
    expected: extra.expected,
  };
}

// 1. Ada returns to one project: 3 commits, 3 dates, one owned repo.
const ada = P("U_ada", "ada-returns", "2024-02-01T00:00:00Z");
const adaRepo = repo("R_notes", "U_ada", "ada-returns/notes-app", "2026-03-01T09:00:00Z");
const adaCommits = [
  commit("a1", "R_notes", "U_ada", "ada-returns/notes-app", "2026-03-03T10:00:00Z", "Add note list"),
  commit("a2", "R_notes", "U_ada", "ada-returns/notes-app", "2026-06-10T10:00:00Z", "Add tags"),
  commit("a3", "R_notes", "U_ada", "ada-returns/notes-app", "2026-09-02T10:00:00Z", "Fix sorting"),
];

// 2. Bo explores: 3 commits in 3 different owned repos.
const bo = P("U_bo", "bo-explores", "2023-05-01T00:00:00Z");
const boRepos = [
  repo("R_b1", "U_bo", "bo-explores/weather-cli", "2026-02-01T09:00:00Z"),
  repo("R_b2", "U_bo", "bo-explores/maze-game", "2026-05-01T09:00:00Z"),
  repo("R_b3", "U_bo", "bo-explores/rss-bot", "2026-08-01T09:00:00Z"),
];
const boCommits = [
  commit("b1", "R_b1", "U_bo", "bo-explores/weather-cli", "2026-02-05T10:00:00Z", "Fetch forecast"),
  commit("b2", "R_b2", "U_bo", "bo-explores/maze-game", "2026-05-09T10:00:00Z", "Draw maze"),
  commit("b3", "R_b3", "U_bo", "bo-explores/rss-bot", "2026-08-14T10:00:00Z", "Parse feed"),
];

// 3. Cy contributes: 3 authored commits on an external repo, one merged PR (opened Oct 3, merged Oct 9).
const cy = P("U_cy", "cy-contributes", "2025-01-10T00:00:00Z");
const cyRepo = repo("R_docs", "U_acme", "acme/docs", "2020-01-01T00:00:00Z", { license: "MIT" });
const cyPr = art("PR_cy", "pr", "R_docs", "U_cy", "https://github.com/acme/docs/pull/12", "Fix install steps", {
  openedAt: "2026-10-03T08:00:00Z", mergedAt: "2026-10-09T15:00:00Z", closedAt: "2026-10-09T15:00:00Z", draft: false, mergedBy: "U_acme_maintainer",
});
const cyItems = [
  commit("c1", "R_docs", "U_cy", "acme/docs", "2026-10-02T10:00:00Z", "Reword step 1"),
  commit("c2", "R_docs", "U_cy", "acme/docs", "2026-10-02T11:00:00Z", "Reword step 2"),
  commit("c3", "R_docs", "U_cy", "acme/docs", "2026-10-03T07:00:00Z", "Add note"),
  { artifact: cyPr, activities: [
    act("PR_cy", "R_docs", "pr_opened", "2026-10-03T08:00:00Z", "U_cy"),
    act("PR_cy", "R_docs", "pr_merged", "2026-10-09T15:00:00Z", "U_cy"),
  ] },
];

// 4. Meera (mixed): July project, August change, October docs PR (opened Oct 4, merged Oct 11).
const meera = P("U_meera", "meera-builds", "2025-06-01T00:00:00Z");
const meeraRepos = [
  repo("R_map", "U_meera", "meera-builds/campus-map", "2026-07-12T09:00:00Z"),
  repo("R_mdocs", "U_proj", "example/docs-project", "2021-01-01T00:00:00Z", { license: "Apache-2.0" }),
];
const meeraPr = art("PR_meera", "pr", "R_mdocs", "U_meera", "https://github.com/example/docs-project/pull/42", "Fix typo in install guide", {
  openedAt: "2026-10-04T08:00:00Z", mergedAt: "2026-10-11T12:00:00Z", closedAt: "2026-10-11T12:00:00Z", draft: false, mergedBy: "U_proj_maintainer",
});
const meeraItems = [
  { artifact: art("R_map", "repo", "R_map", "U_meera", "https://github.com/meera-builds/campus-map", "campus-map"),
    activity: act("R_map", "R_map", "repo_created", "2026-07-12T09:00:00Z", "U_meera") },
  commit("m1", "R_map", "U_meera", "meera-builds/campus-map", "2026-07-12T10:00:00Z", "Add map"),
  commit("m2", "R_map", "U_meera", "meera-builds/campus-map", "2026-08-20T10:00:00Z", "Add search"),
  { artifact: meeraPr, activities: [
    act("PR_meera", "R_mdocs", "pr_opened", "2026-10-04T08:00:00Z", "U_meera"),
    act("PR_meera", "R_mdocs", "pr_merged", "2026-10-11T12:00:00Z", "U_meera"),
  ] },
];

// 5-7. Quiet profiles.
const nia = P("U_nia", "new-user-nia", "2026-11-10T00:00:00Z");
const omar = P("U_omar", "old-repo-omar", "2022-01-01T00:00:00Z");
const omarRepo = repo("R_old", "U_omar", "old-repo-omar/old-site", "2023-04-01T00:00:00Z");
const omarOrigin = art("R_old", "repo", "R_old", "U_omar", "https://github.com/old-repo-omar/old-site", "old-site");
const lee = P("U_lee", "limited-lee", "2021-01-01T00:00:00Z");

const NOV = "2026-11-28";
const SEP = "2026-09-30";

export const histories = [
  history("ada-returns", ada, [adaRepo], [
    { artifact: art("R_notes", "repo", "R_notes", "U_ada", "https://github.com/ada-returns/notes-app", "notes-app"),
      activity: act("R_notes", "R_notes", "repo_created", "2026-03-01T09:00:00Z", "U_ada") },
    ...adaCommits,
  ], { expected: { [NOV]: { route: "builder", defaultCard: "wait-i-made-that",
    cards: [{ ruleId: "wait-i-made-that", evidence: ["C_a1", "C_a3"] }] } } }),

  history("bo-explores", bo, boRepos, boCommits, { expected: { [NOV]: { route: "builder", defaultCard: "side-quest-had-lore",
    cards: [{ ruleId: "side-quest-had-lore", evidence: ["C_b1", "C_b2", "C_b3"] }] } } }),

  history("cy-contributes", cy, [cyRepo], cyItems, { expected: { [NOV]: { route: "open-source", defaultCard: "made-the-credits",
    cards: [{ ruleId: "made-the-credits", evidence: ["PR_cy"] }] } } }),

  history("meera-builds", meera, meeraRepos, meeraItems, { expected: {
    [SEP]: { route: "builder", defaultCard: "wait-i-made-that",
      cards: [{ ruleId: "wait-i-made-that", evidence: ["C_m1", "C_m2"] }] },
    [NOV]: { route: "builder", defaultCard: "wait-i-made-that",
      cards: [{ ruleId: "wait-i-made-that", evidence: ["C_m1", "C_m2"] }, { ruleId: "made-the-credits", evidence: ["PR_meera"] }] },
  } }),

  history("new-user-nia", nia, [], [], { expected: { [NOV]: { route: "quiet", defaultCard: "episode-zero",
    cards: [{ ruleId: "episode-zero", evidence: [] }] } } }),

  history("old-repo-omar", omar, [omarRepo], [], {
    origins: [{ artifactId: "R_old", repoId: "R_old", kind: "repo_created", occurredAt: "2023-04-01T00:00:00Z", artifact: omarOrigin }],
    expected: { [NOV]: { route: "quiet", defaultCard: "last-save-found",
      cards: [{ ruleId: "last-save-found", evidence: ["R_old"] }] } } }),

  history("limited-lee", lee, [], [], {
    restricted: true,
    coverage: complete.map((c) => (c.source === "profile" ? c : { source: c.source, state: "unknown", reason: "restricted" })),
    expected: { [NOV]: { route: "quiet", defaultCard: "quiet-window", cards: [{ ruleId: "quiet-window", evidence: [] }] } } }),
];

export const CUTOFFS = { SEP, NOV };

/** Snapshot as seen at `cutoff` (YYYY-MM-DD): window end is exclusive; later facts are removed. */
export function snapshotAt(h, cutoff) {
  const end = `${cutoff}T00:00:00Z`;
  const s = h.snapshot;
  const activities = s.activities.filter((a) => a.occurredAt < end);
  const live = new Set(activities.map((a) => a.artifactId));
  const hide = (v) => (v && v < end ? v : null);
  const artifacts = s.artifacts.filter((a) => live.has(a.id)).map((a) =>
    a.kind === "pr" ? { ...a, mergedAt: hide(a.mergedAt), closedAt: hide(a.closedAt) } : a);
  return { ...s, window: { start: "2026-01-01T00:00:00Z", end }, artifacts, activities };
}
