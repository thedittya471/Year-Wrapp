import { CARDS, HOOK_FACT, HOOK_PLAIN, ITEM_TEXT, ITEM_VISUAL, NEUTRAL_TEXT, QUIET } from "./catalog.js";
import { OSI_APPROVED } from "../github/approved-licenses.js";

// Pure functions: snapshot in, story out. Same snapshot gives the same story.
// Returns { route, defaultCardId, cards, scenes, receipts }. cards[i].ruleId/evidence are internal
// (artifact IDs); the HTTP layer strips them.

const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
const chrono = (a, b) => cmp(a.at, b.at) || cmp(a.artifactId, b.artifactId) || cmp(a.kind, b.kind);
const date = (iso) => iso.slice(0, 10);

function index(snapshot) {
  const repos = new Map(snapshot.repos.map((r) => [r.id, r]));
  const artifacts = new Map(snapshot.artifacts.map((a) => [a.id, a]));
  const items = snapshot.activities
    .filter((a) => artifacts.has(a.artifactId) && repos.has(a.repoId))
    .map((a) => ({ ...a, at: a.occurredAt, artifact: artifacts.get(a.artifactId), repo: repos.get(a.repoId) }))
    .sort(chrono);
  return { items, profile: snapshot.profile };
}

const ownedRepo = (x, profile) => x.repo.ownerId === profile.id && !x.repo.fork;
const external = (x, profile) => x.repo.ownerId !== profile.id;
const osi = (x) => OSI_APPROVED.has(x.repo.license);
const dates = (list) => [...new Set(list.map((i) => date(i.at)))].sort();

// strongest-first ordering for external PR cards: licensed repo, then later date, then ID
const strongest = (a, b) => Number(osi(b)) - Number(osi(a)) || cmp(b.at, a.at) || cmp(a.artifactId, b.artifactId);

function evaluate({ items, profile }, projectsComplete) {
  const earned = [];
  const add = (id, evidence, params, voteDates) => earned.push({ id, ...CARDS[id], evidence, params, voteDates });

  const commits = items.filter((i) => i.kind === "commit_authored" && ownedRepo(i, profile));
  const byRepo = new Map();
  for (const c of commits) byRepo.set(c.repoId, [...(byRepo.get(c.repoId) ?? []), c]);

  // Builder
  let strongRepo = null;
  for (const list of byRepo.values()) {
    const n = dates(list).length;
    if (n >= 2 && (!strongRepo || n > dates(strongRepo).length)) strongRepo = list;
  }
  if (strongRepo) {
    const first = strongRepo[0];
    const last = strongRepo[strongRepo.length - 1];
    add("wait-i-made-that", [first, last], { repo: first.repo, dates: [first.at, last.at] }, dates(strongRepo));
  }
  if (byRepo.size >= 2) {
    const firsts = [...byRepo.values()].map((l) => l[0]).sort(chrono).slice(0, 3);
    add("side-quest-had-lore", firsts, { repos: firsts.map((i) => i.repo) }, dates(firsts));
  }
  const issues = items.filter((i) => i.kind === "issue_opened");
  const looseReviews = items.filter((i) => i.kind === "review_submitted" && external(i, profile) && !osi(i));
  if (!strongRepo && byRepo.size < 2) {
    const pick = [...commits, ...issues, ...looseReviews].sort(chrono)[0];
    if (pick) add("highlight-reel", [pick], { text: `${ITEM_TEXT[pick.kind](pick)}` }, dates([pick]));
  }
  // "setup only" is a claim about commits, so it needs the commit source to have completed
  const standby = !projectsComplete ? [] : items.filter((i) => i.kind === "repo_created" && ownedRepo(i, profile) && !byRepo.has(i.repoId));
  if (standby.length) add("repo-on-standby", [standby[0]], { repo: standby[0].repo, dates: [standby[0].at] }, dates(standby));

  // Open Source: classified by the base repo, never by public visibility alone
  const prs = items.filter((i) => i.artifact.kind === "pr" && external(i, profile));
  const merged = prs.filter((i) => i.kind === "pr_merged");
  const mergedIds = new Set(merged.map((i) => i.artifactId));
  const opened = prs.filter((i) => i.kind === "pr_opened" && !i.artifact.draft && !mergedIds.has(i.artifactId));
  const reviews = items.filter((i) => i.kind === "review_submitted" && external(i, profile) && osi(i));
  if (merged.length) { const p = [...merged].sort(strongest)[0]; add("made-the-credits", [p], { repo: p.repo, dates: [p.at], openSource: osi(p) }, dates(merged)); }
  if (opened.length) { const p = [...opened].sort(strongest)[0]; add("pov-you-hit-send", [p], { repo: p.repo, dates: [p.at], openSource: osi(p) }, dates(opened)); }
  if (reviews.length) { const r = reviews[0]; add("second-pair-of-eyes", [r], { repo: r.repo, dates: [r.at] }, dates(reviews)); }

  if (!earned.length) {
    const pick = items.find((i) => i.kind === "commit_authored" || (i.kind === "pr_merged" && !external(i, profile)));
    if (pick) add("highlight-reel", [pick], { text: ITEM_TEXT[pick.kind](pick) }, dates([pick]));
  }

  // Votes per route: distinct active dates across all eligible stories, each date once per route.
  const votes = { builder: new Set(), "open-source": new Set() };
  for (const c of earned) for (const d of c.voteDates) votes[c.route].add(d);
  for (const i of [...commits, ...standby, ...issues, ...looseReviews]) votes.builder.add(date(i.at));
  return { earned, votes };
}

function chooseRoute(earned, votes) {
  const has = (route) => earned.some((c) => c.route === route);
  if (has("builder") && has("open-source")) {
    const b = votes.builder.size;
    const o = votes["open-source"].size;
    if (b !== o) return b > o ? "builder" : "open-source";
    if (earned.some((c) => c.id === "made-the-credits")) return "open-source"; // verified upstream merge
    if (earned.some((c) => c.id === "wait-i-made-that" || c.id === "side-quest-had-lore")) return "builder"; // documented project change
    return "builder"; // fixed catalog order
  }
  return has("builder") ? "builder" : has("open-source") ? "open-source" : "quiet";
}

function quietStory(snapshot, year) {
  const { profile, window } = snapshot;
  const uncertain = snapshot.restricted || snapshot.coverage.some((c) => c.state !== "complete");
  let id = null;
  let params = {};
  if (uncertain) id = "quiet-window";
  else if (profile.createdAt >= window.start) id = "episode-zero";
  else if (snapshot.origins.length) {
    const o = [...snapshot.origins].sort((a, b) => cmp(b.occurredAt, a.occurredAt) || cmp(a.artifactId, b.artifactId))[0];
    const repo = snapshot.repos.find((r) => r.id === o.repoId);
    if (repo) { id = "last-save-found"; params = { repo, dates: [o.occurredAt], artifact: o.artifact }; }
  }
  if (!id) return { route: "quiet", defaultCardId: null, cards: [], receipts: [], scenes: [{ id: "s1", visual: "desk", text: NEUTRAL_TEXT(year), receiptIds: [] }] };
  const q = QUIET[id];
  const receipts = [];
  if (params.artifact) receipts.push({ id: "r1", title: params.artifact.title || params.repo.fullName, url: params.artifact.url, date: date(params.dates[0]) });
  const receiptIds = receipts.map((r) => r.id);
  return {
    route: "quiet", defaultCardId: id, receipts,
    cards: [{ id, ruleId: id, title: q.title, proof: q.proof(params), receiptIds, evidence: params.artifact ? [params.artifact.id] : [] }],
    scenes: [{ id: "s1", visual: "desk", text: q.text(year, params), receiptIds }],
  };
}

export function selectStory(snapshot) {
  const year = snapshot.year;
  const { earned, votes } = evaluate(index(snapshot), snapshot.coverage.some((c) => c.source === "projects" && c.state === "complete"));
  const route = chooseRoute(earned, votes);
  if (route === "quiet") return quietStory(snapshot, year);

  const byPriority = (a, b) => a.priority - b.priority;
  const main = earned.filter((c) => c.route === route).sort(byPriority)[0];
  const ids = new Set(main.evidence.map((e) => e.artifactId));
  const alt = earned.filter((c) => c !== main && c.evidence.every((e) => !ids.has(e.artifactId)))
    .sort((a, b) => Number(a.route === route) - Number(b.route === route) || byPriority(a, b))[0];
  const chosen = alt ? [main, alt] : [main];

  // Receipts: one per evidence artifact, numbered in story order.
  const evidence = [...new Map(chosen.flatMap((c) => c.evidence).sort(chrono).map((e) => [e.artifactId, e])).values()];
  const receipts = evidence.map((e, n) => ({ id: `r${n + 1}`, title: e.artifact.title || e.repo.fullName, url: e.artifact.url, date: date(e.at) }));
  const rid = new Map(evidence.map((e, n) => [e.artifactId, `r${n + 1}`]));

  const cards = chosen.map((c) => ({ id: c.id, ruleId: c.id, title: c.title, proof: c.proof(c.params), receiptIds: c.evidence.map((e) => rid.get(e.artifactId)), evidence: c.evidence.map((e) => e.artifactId) }));

  // Hook: a timely fact that teases the payoff. If the latest fact is already the main story, just open plainly.
  const latest = evidence[evidence.length - 1];
  const mainIds = new Set(main.evidence.map((e) => e.artifactId));
  const partialYear = snapshot.window.end < `${year + 1}-01-01`;
  const hook = !mainIds.has(latest.artifactId)
    ? { text: HOOK_FACT(latest), receiptIds: [rid.get(latest.artifactId)] }
    : { text: HOOK_PLAIN(year, partialYear), receiptIds: [] };
  const scenes = [{ visual: "calendar", ...hook }];
  for (const e of evidence) scenes.push({ visual: ITEM_VISUAL[e.kind], text: ITEM_TEXT[e.kind](e), receiptIds: [rid.get(e.artifactId)], caption: e.artifact.title || e.repo.fullName });
  scenes.push({ visual: route === "builder" ? "repo" : "pr", text: cards[0].title, caption: cards[0].proof, receiptIds: cards[0].receiptIds });
  scenes.forEach((s, n) => { s.id = `s${n + 1}`; });

  return { route, defaultCardId: main.id, cards, scenes, receipts };
}
