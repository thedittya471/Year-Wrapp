import { CARDS, day, HOOK_PLAIN, ITEM_TEXT, ITEM_VISUAL, NEUTRAL_TEXT, QUIET } from "./catalog.js";
import { OSI_APPROVED } from "../github/approved-licenses.js";
import { isComplete } from "./snapshot.js";
import { journeyMoment } from "./journey-moment.js";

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
const osi = (x) => (x.repo.visibility ?? "public") === "public" && OSI_APPROVED.has(x.repo.license);
const repoName = (item) => item.repo.fullName.split("/").at(-1);
const dates = (list) => [...new Set(list.map((i) => date(i.at)))].sort();
const LFX = { label: "Explore LFX Mentorship", url: "https://mentorship.linuxfoundation.org/" };
const PROGRAMS = [
  { label: "Hacktoberfest", url: "https://hacktoberfest.com/" }, LFX,
  { label: "Google Summer of Code", url: "https://developers.google.com/open-source/gsoc/timeline" },
  { label: "Outreachy", url: "https://www.outreachy.org/docs/applicant/" },
];

function octoberRoast(snapshot, { items, profile }, viewedAt) {
  const { year, window } = snapshot;
  if (!viewedAt.startsWith(`${year}-`) || date(window.end) < `${year}-11-15` ||
      snapshot.restricted || !isComplete(snapshot)) return null;
  const upstream = items.filter((item) => external(item, profile) && osi(item));
  if (upstream.some((item) => !item.at.startsWith(`${year}-10`))) return null;
  const days = dates(upstream).map((value) => Number(value.slice(8)));
  if (days.length < 16) return null;
  const novemberDays = Math.min(30, Math.floor((Date.parse(window.end) - Date.UTC(year, 10, 1)) / 86_400_000));
  return { days, novemberDays, evidence: [upstream[0], upstream.at(-1)] };
}

// strongest-first ordering for external PR cards: licensed repo, then later date, then ID
const strongest = (a, b) => Number(osi(b)) - Number(osi(a)) || cmp(b.at, a.at) || cmp(a.artifactId, b.artifactId);

function evaluate({ items, profile }, projectsComplete) {
  const earned = [];
  const add = (id, evidence, params, voteDates, route = CARDS[id].route) =>
    earned.push({ id, ...CARDS[id], route, evidence, params, voteDates });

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
  const issues = items.filter((i) => i.kind === "issue_opened" && !(external(i, profile) && osi(i)));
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
  for (const [id, list] of [["made-the-credits", merged], ["pov-you-hit-send", opened]]) {
    if (!list.length) continue;
    const p = [...list].sort(strongest)[0];
    const openSource = osi(p);
    add(id, [p], { repo: p.repo, dates: [p.at], openSource },
      dates(list.filter((item) => osi(item) === openSource)), openSource ? "open-source" : "builder");
  }
  if (reviews.length) { const r = reviews[0]; add("second-pair-of-eyes", [r], { repo: r.repo, dates: [r.at] }, dates(reviews)); }

  if (!earned.length) {
    const pick = items.find((i) => ITEM_TEXT[i.kind]);
    if (pick) {
      const route = external(pick, profile) && osi(pick) ? "open-source" : "builder";
      add("highlight-reel", [pick], { text: ITEM_TEXT[pick.kind](pick) }, dates([pick]), route);
    }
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
    if (earned.some((c) => c.id === "made-the-credits" && c.route === "open-source")) return "open-source";
    if (earned.some((c) => c.id === "wait-i-made-that" || c.id === "side-quest-had-lore")) return "builder"; // documented project change
    return "builder"; // fixed catalog order
  }
  return has("builder") ? "builder" : has("open-source") ? "open-source" : "quiet";
}

function quietStory(snapshot, month) {
  const year = snapshot.year;
  const { profile, window } = snapshot;
  const uncertain = snapshot.restricted || snapshot.coverage.some((c) => c.state !== "complete");
  let id = null;
  let params = { connected: snapshot.connected };
  if (uncertain) id = "quiet-window";
  else if (profile.createdAt >= window.start) id = "episode-zero";
  else if (snapshot.origins.length) {
    const o = [...snapshot.origins].sort((a, b) => cmp(b.occurredAt, a.occurredAt) || cmp(a.artifactId, b.artifactId))[0];
    const repo = snapshot.repos.find((r) => r.id === o.repoId);
    if (repo) { id = "last-save-found"; params = { ...params, repo, dates: [o.occurredAt], artifact: o.artifact }; }
  }
  const freshStart = month === "01" || month === "02";
  const yearEnd = month === "11" || month === "12";
  const empty = !snapshot.repos.length && !snapshot.calendar?.contributions;
  if (!id) {
    const text = empty && freshStart ? "Bro, the spider’s already clocked in. This year’s yours if you lock in."
      : empty && yearEnd ? "Brooo, the spider got promoted. Next year’s still yours, baccha."
      : NEUTRAL_TEXT(year, snapshot.connected);
    return { route: "quiet", defaultCardId: null, cards: [], receipts: [], scenes: [{ id: "s1", visual: "desk", text, receiptIds: [],
      ...(empty && { emptyWorkshop: true }), ...(empty && (freshStart || yearEnd) && { action: PROGRAMS[2] }) }] };
  }
  const q = QUIET[id];
  const receipts = [];
  if (params.artifact) receipts.push({ id: "r1", title: params.artifact.title || params.repo.fullName, url: params.artifact.url, date: date(params.dates[0]) });
  const receiptIds = receipts.map((r) => r.id);
  const caption = id === "episode-zero" && empty && (freshStart || yearEnd)
    ? (freshStart ? "This year’s yours if you lock in." : "Next year’s still yours, baccha.")
    : null;
  return {
    route: "quiet", defaultCardId: id, receipts,
    cards: [{ id, ruleId: id, title: q.title, proof: q.proof(params), receiptIds, evidence: params.artifact ? [params.artifact.id] : [] }],
    scenes: [{ id: "s1", visual: "desk", text: q.text(year, params), receiptIds, ...(caption && { caption }) }],
  };
}

export function selectStory(snapshot, viewedAt = snapshot.window.end) {
  const year = snapshot.year;
  const month = viewedAt.slice(5, 7);
  const yearRecap = month === "12";
  const indexed = index(snapshot);
  const projects = snapshot.coverage.filter(({ source }) => source === "projects");
  const { earned, votes } = evaluate(indexed, projects.length > 0 && projects.every(({ state }) => state === "complete"));
  const route = chooseRoute(earned, votes);
  if (route === "quiet") return quietStory(snapshot, month);

  const byPriority = (a, b) => a.priority - b.priority;
  const main = earned.filter((c) => c.route === route).sort(byPriority)[0];
  const ids = new Set(main.evidence.map((e) => e.artifactId));
  const alt = earned.filter((c) => c !== main && c.evidence.every((e) => !ids.has(e.artifactId)))
    .sort((a, b) => Number(a.route === route) - Number(b.route === route) || byPriority(a, b))[0];
  const chosen = alt ? [main, alt] : [main];
  const roast = octoberRoast(snapshot, indexed, viewedAt);
  const moment = roast ? null : journeyMoment(indexed, snapshot);

  // Receipts: one per evidence artifact, numbered in story order.
  const evidence = [...new Map(chosen.flatMap((c) => c.evidence).sort(chrono).map((e) => [e.artifactId, e])).values()];
  const highlights = [...evidence, ...(roast?.evidence ?? []), ...(moment?.evidence ?? [])];
  const yearHighlights = [];
  if (yearRecap) {
    const quarter = (item) => Math.ceil(Number(item.at.slice(5, 7)) / 3);
    const covered = new Set(highlights.map(quarter));
    const seen = new Set(highlights.map((item) => item.artifactId));
    for (const item of indexed.items) {
      if (covered.has(quarter(item)) || seen.has(item.artifactId)) continue;
      yearHighlights.push(item);
      covered.add(quarter(item));
      seen.add(item.artifactId);
    }
    const latest = indexed.items.at(-1);
    if (latest?.at.startsWith(`${year}-12`) && !seen.has(latest.artifactId) &&
        ![...highlights, ...yearHighlights].some((item) => item.at.startsWith(`${year}-12`))) {
      yearHighlights.push(latest);
    }
  }
  const receiptEvidence = [...new Map([...highlights, ...yearHighlights].sort(chrono).map((e) => [e.artifactId, e])).values()];
  const receipts = receiptEvidence.map((e, n) => ({ id: `r${n + 1}`, title: e.artifact.title || e.repo.fullName, url: e.artifact.url, date: date(e.at) }));
  const rid = new Map(receiptEvidence.map((e, n) => [e.artifactId, `r${n + 1}`]));

  const cards = chosen.map((c) => ({ id: c.id, ruleId: c.id, title: c.title, proof: c.proof(c.params), receiptIds: c.evidence.map((e) => rid.get(e.artifactId)), evidence: c.evidence.map((e) => e.artifactId) }));

  const partialYear = snapshot.window.end < `${year + 1}-01-01`;
  const currentEdition = viewedAt.startsWith(`${year}-`);
  const october = (month === "10" && currentEdition) || month === "11" || month === "12";
  const octoberFacts = new Map();
  const octoberItems = [];
  if (october) {
    for (const item of indexed.items) {
      if (item.at.slice(0, 7) !== `${year}-10`) continue;
      octoberItems.push(item);
      octoberFacts.set(item.kind, (octoberFacts.get(item.kind) ?? 0) + 1);
    }
  }
  const publicLabel = snapshot.connected ? "" : "public ";
  const counts = [
    ["commit_authored", `${publicLabel}commit`, `${publicLabel}commits`],
    ["pr_opened", "PR opened", "PRs opened"],
    ["pr_merged", "authored PR merged", "authored PRs merged"],
    ["review_submitted", "review", "reviews"],
    ["issue_opened", "issue opened", "issues opened"],
    ["repo_created", `${publicLabel}repo created`, `${publicLabel}repos created`],
  ].flatMap(([kind, singular, plural]) => {
    const count = octoberFacts.get(kind);
    return count ? [`${count} ${count === 1 ? singular : plural}`] : [];
  });
  const upstream = indexed.items.some((item) => external(item, indexed.profile) && osi(item));
  const seasonal = month === "09" && currentEdition;
  const activeDays = yearRecap ? dates(indexed.items) : [];
  const hook = yearRecap ? {
    text: HOOK_PLAIN(year, partialYear),
    caption: activeDays.length > 1
      ? `From ${day(activeDays[0])} to ${day(activeDays.at(-1))}. We found ${publicLabel}activity on ${activeDays.length} days.`
      : activeDays.length === 1 ? `Your story starts on ${day(activeDays[0])}.` : undefined,
  } : seasonal ? {
    text: "Brooo, October’s around the corner.",
    caption: upstream ? "Same crew again, or are we giving a new repo a plot twist?" : "Krazy progress going. Maybe try open source next?",
    octoberRun: { kind: "invite", days: [] },
    programs: PROGRAMS,
  } : month === "11" && currentEdition && !counts.length && !snapshot.restricted && isComplete(snapshot) ? {
    text: "Brooo, pretty dry October for you.",
    caption: `We found ${publicLabel}work elsewhere in your year, and no observed ${publicLabel}activity in October.`,
    octoberRun: { kind: "dry", days: [] },
    action: LFX,
  } : counts.length ? {
    text: month === "10" ? "October so far." : "Your October.",
    caption: `Observed in October ${year}: ${counts.join(" · ")}.`,
  } : {
    text: HOOK_PLAIN(year, partialYear),
    caption: `Follow the work we found in ${main.evidence[0].repo.fullName}.`,
  };
  const scenes = [{ visual: "calendar", ...hook, receiptIds: [] }];
  const firstPr = indexed.items.find((item) => item.kind === "pr_opened" && !item.artifact.draft && external(item, indexed.profile));
  const beats = [];
  for (let i = 0; i < evidence.length; i++) {
    const first = evidence[i];
    const next = evidence[i + 1];
    if (first.kind === "commit_authored" && next?.kind === "commit_authored" && first.repoId === next.repoId) {
      const from = first.artifact.title;
      const to = next.artifact.title;
      beats.push({ at: first.at, visual: "repo",
        text: `${day(first.at)}: ${repoName(first)} took shape.`,
        caption: from && to && from !== to ? `“${from}” → “${to}” by ${day(next.at)}.` : `You came back with another commit on ${day(next.at)}.`,
        receiptIds: [rid.get(first.artifactId), rid.get(next.artifactId)],
      });
      i++;
      continue;
    }
    const celebration = first === firstPr ? {
      open: "Lessgoo, congrats on opening your first PR!",
      closed: "You hit send. The PR closed, but episode one still happened.",
    }[first.artifact.state ?? (first.artifact.closedAt ? "closed" : "open")] : null;
    const title = first.artifact.title || first.repo.fullName;
    const text = celebration ?? {
      issue_opened: "You put a problem on the board.",
      review_submitted: "Somebody got a second pair of eyes.",
      release_published: "Version one exists.",
    }[first.kind] ?? ITEM_TEXT[first.kind](first);
    beats.push({ at: first.at, visual: ITEM_VISUAL[first.kind], text, receiptIds: [rid.get(first.artifactId)],
      caption: celebration && first.artifact.state !== "closed" ? `First ${publicLabel}upstream PR we found this year. ${title}` : title });
  }
  if (moment && !(moment.evidence[0].kind === "release_published" && evidence.includes(moment.evidence[0]))) {
    beats.push({ at: moment.at, ...moment.scene, receiptIds: moment.evidence.map((item) => rid.get(item.artifactId)) });
  }
  for (const item of yearHighlights) {
    beats.push({ at: item.at, visual: ITEM_VISUAL[item.kind], text: ITEM_TEXT[item.kind](item),
      caption: item.artifact.title || repoName(item), receiptIds: [rid.get(item.artifactId)] });
  }
  for (const scene of beats.sort((a, b) => cmp(a.at, b.at))) {
    delete scene.at;
    scenes.push(scene);
  }

  if (roast) scenes.push({
    visual: "calendar",
    text: "Phir kya hua? Ghee khatam?",
    caption: `${roast.days.length} days of public open-source activity in October. No upstream activity observed November 1–${roast.novemberDays} (UTC).`,
    octoberRun: { kind: "roast", days: roast.days, novemberDays: roast.novemberDays },
    receiptIds: roast.evidence.map((item) => rid.get(item.artifactId)),
    action: LFX,
  });
  else if (currentEdition && (month === "11" || month === "12")) {
    const days = dates(octoberItems).map((value) => Number(value.slice(8)));
    const personalOctober = octoberItems.every((item) => ownedRepo(item, indexed.profile));
    if (days.length >= 16) scenes.push({
      visual: "calendar",
      text: indexed.items.some((item) => item.at.startsWith(`${year}-11`) && external(item, indexed.profile) && osi(item))
        ? "Hmm, so were you addicted to open source or what?" : "Brooo, October was your month.",
      caption: `${days.length} days with observed ${publicLabel}GitHub activity in October.`,
      octoberRun: { kind: "great", days },
      receiptIds: evidence.filter((item) => item.at.startsWith(`${year}-10`)).map((item) => rid.get(item.artifactId)),
      ...(personalOctober && { action: LFX }),
    });
  }

  const project = evidence.find((item) => item.kind === "commit_authored" && ownedRepo(item, indexed.profile));
  const crossing = project && evidence.find((item) => (item.kind === "pr_opened" || item.kind === "pr_merged") &&
    external(item, indexed.profile) && item.at > project.at);
  const nextRepo = repoName(crossing ?? project ?? main.evidence.at(-1));
  const closer = currentEdition && month === "11" ? `Does ${nextRepo} get another chapter in December?`
    : currentEdition && month === "12" ? `Does ${nextRepo} get another chapter next year?`
    : null;
  const ending = crossing ? {
    text: "From your repo to someone else’s.",
    caption: `You worked on ${repoName(project)}, then your PR ${crossing.kind === "pr_merged" ? "landed in" : "went up for review in"} ${repoName(crossing)}.`,
    receiptIds: [rid.get(project.artifactId), rid.get(crossing.artifactId)],
  } : main.id === "wait-i-made-that" ? {
    text: `You kept building ${repoName(main.evidence[0])}.`,
    receiptIds: cards[0].receiptIds,
  } : cards[0];
  const caption = [ending.caption ?? ending.proof, closer].filter(Boolean).join(" ");
  scenes.push({ visual: route === "builder" ? "repo" : "pr", text: ending.text ?? ending.title,
    receiptIds: ending.receiptIds, ...(caption && { caption }) });
  scenes.forEach((s, n) => { s.id = `s${n + 1}`; });

  return { route, defaultCardId: main.id, cards, scenes, receipts };
}
