export const ARCHETYPE_THRESHOLDS = {
  midnight: { commits: 50, ratio: .4, start: 0, end: 5 },
  gravekeeper: { repos: 10, ratio: .6, days: 90 },
  merchant: { merges: 30, ratio: 1.5, others: 10 },
  hopper: { languages: 5, minimumShare: .05, maximumShare: .5, repos: 3 },
  pony: { commits: 50, ratio: .85 },
  weekend: { commits: 50, ratio: .6, weekends: 8 },
  refactor: { commits: 50, matches: 15, ratio: .25 },
  bugs: { commits: 50, matches: 20, ratio: .35 },
  architect: { commits: 50, matches: 15, ratio: .25, categories: 3 },
  assassin: { commits: 15, maxCommits: 150, median: 150, lines: 5000, months: 3 },
};

export const UNDEFINED_ARCHETYPE = {
  title: "The Undefined", proof: "Even GitHub couldn't put you in a box.",
};
export function parseArchetypeThresholds(raw) {
  if (!raw) return ARCHETYPE_THRESHOLDS;
  const overrides = JSON.parse(raw);
  if (!overrides || typeof overrides !== "object" || Array.isArray(overrides)) throw new Error("Invalid archetype thresholds");
  const thresholds = structuredClone(ARCHETYPE_THRESHOLDS);
  for (const [rule, values] of Object.entries(overrides)) {
    if (!Object.hasOwn(thresholds, rule) || !values || typeof values !== "object" || Array.isArray(values)) throw new Error("Invalid archetype thresholds");
    for (const [metric, value] of Object.entries(values)) {
      const fraction = ["ratio", "minimumShare", "maximumShare"].includes(metric);
      if (!Object.hasOwn(thresholds[rule], metric) || !Number.isFinite(value) || (metric === "start" ? value < 0 : value <= 0) ||
          (!fraction && !Number.isSafeInteger(value)) || (fraction && rule !== "merchant" && value > 1) ||
          (metric === "end" && value > 24)) throw new Error("Invalid archetype thresholds");
      thresholds[rule][metric] = value;
    }
  }
  if (thresholds.midnight.start >= thresholds.midnight.end || thresholds.hopper.minimumShare > thresholds.hopper.maximumShare ||
      thresholds.assassin.commits > thresholds.assassin.maxCommits) throw new Error("Invalid archetype thresholds");
  return thresholds;
}
const REFACTOR = /\b(?:refactor|restructure|cleanup|simplify|reorganize|rewrite|modularize|extract)\b/i;
const BUG_FIX = /\b(?:fix|bugfix|hotfix|patch|revert|regression|rollback|bug)\b/i;
const dayMs = 86_400_000;
const MIDNIGHT_MENACE = ["midnight-menace", "Midnight Menace", "Production fears you after 2 AM.",
  "You do a large share of your coding while the rest of the world is asleep."];

export function commitThemes(message) {
  return { refactor: REFACTOR.test(message), bugFix: BUG_FIX.test(message),
    revert: /\b(?:revert|rollback)\b/i.test(message), hotfix: /\bhotfix\b/i.test(message) };
}

function localCommitTimes(commits, timeZone, { start, end }) {
  if (!timeZone) return null;
  const clock = new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hourCycle: "h23" });
  const hours = Array(24).fill(0);
  const weekends = new Set();
  let weekendCommits = 0;
  let total = 0;
  for (const { occurredAt } of commits) {
    const parts = Object.fromEntries(clock.formatToParts(new Date(occurredAt)).map(({ type, value }) => [type, value]));
    const date = `${parts.year}-${parts.month}-${parts.day}`;
    if (date < start.slice(0, 10) || date >= end.slice(0, 10)) continue;
    total++;
    hours[Number(parts.hour)]++;
    const at = Date.parse(date);
    const weekday = new Date(at).getUTCDay();
    if (weekday === 0 || weekday === 6) {
      weekendCommits++;
      weekends.add(weekday === 0 ? at - dayMs : at);
    }
  }
  return { total, hours, weekendCommits, weekends: weekends.size };
}

export function gravekeeperCandidates(snapshot, { repos: minimum, days, ratio }) {
  if (!snapshot.coverage?.some(({ source, state }) => source === "owned_repos" && state === "complete")) return null;
  const last = new Map();
  for (const { repoId, occurredAt } of snapshot.activities) {
    last.set(repoId, Math.max(last.get(repoId) ?? 0, Date.parse(occurredAt)));
  }
  const start = Date.parse(snapshot.window.start);
  const end = Date.parse(snapshot.window.end);
  const idleSince = end - days * dayMs;
  let created = 0;
  let eligible = 0;
  const inactive = [];
  for (const repo of snapshot.repos) {
    const createdAt = Date.parse(repo.createdAt);
    if (repo.ownerId !== snapshot.profile.id || repo.fork || !(createdAt >= start && createdAt < end)) continue;
    if (repo.archived === undefined) return null;
    if (repo.archived) continue;
    created++;
    if (createdAt > idleSince) continue;
    const pushed = repo.pushedAt === null ? createdAt : Date.parse(repo.pushedAt);
    const updated = Date.parse(repo.updatedAt);
    if (!Number.isFinite(pushed) || !Number.isFinite(updated)) return null;
    const latest = Math.max(createdAt, pushed, updated, last.get(repo.id) ?? 0);
    if (latest >= end) return null;
    eligible++;
    if (latest <= idleSince) inactive.push(repo);
  }
  return created >= minimum && eligible && inactive.length / eligible >= ratio ? { eligible, inactive } : null;
}

const percent = (ratio) => `${Math.round(ratio * 100)}%`;

export function qualifyArchetypes(snapshot, activity, timeZone, limits = ARCHETYPE_THRESHOLDS) {
  const matches = [];
  const commitActivities = snapshot.activities.filter(({ kind }) => kind === "commit_authored");
  const commits = commitActivities.length;
  const complete = (source) => snapshot.coverage?.some((entry) => entry.source === source && entry.state === "complete");
  const completeCommits = complete("projects") && complete("discovery") && complete("owned_repos");
  const coverage = completeCommits && !snapshot.restricted ? 1 : .8;
  const over = (value, threshold) => Math.max(0, Math.min(1, value / threshold - 1));
  const add = (id, title, tagline, description, proof, support, minimum, strength, dataCoverage = coverage) => {
    const confidence = Math.round(50 + 25 * strength + 15 * over(support, minimum) + 10 * dataCoverage);
    matches.push({ id, support, coverage: dataCoverage, confidence, badge: { title, tagline, description, proof, confidence } });
  };

  const local = completeCommits ? localCommitTimes([...commitActivities, ...(snapshot.boundaryCommits ?? [])], timeZone, snapshot.window) : null;
  const midnight = limits.midnight;
  if (local?.total >= midnight.commits) {
    const night = local.hours.slice(midnight.start, midnight.end).reduce((sum, count) => sum + count, 0);
    const ratio = night / local.total;
    const busiestHour = local.hours.indexOf(Math.max(...local.hours));
    if (ratio >= midnight.ratio) add(...MIDNIGHT_MENACE,
      `${night} of ${local.total} observed commits were made overnight in ${timeZone}. Your busiest hour was ${String(busiestHour).padStart(2, "0")}:00.`,
      night, midnight.ratio * midnight.commits, over(ratio, midnight.ratio));
  }
  const rhythm = activity.rhythm;
  if (!matches.some(({ id }) => id === MIDNIGHT_MENACE[0]) && rhythm?.commitDays >= 12 && rhythm.nightDays * 5 >= rhythm.commitDays * 3) {
    add(...MIDNIGHT_MENACE,
      `On ${rhythm.nightDays} of ${rhythm.commitDays} observed commit days, you authored a commit between 10 p.m. and 5 a.m. (${rhythm.timeZone}).`,
      rhythm.nightDays, 12 * .6, over(rhythm.nightDays / rhythm.commitDays, .6));
  }
  const weekend = limits.weekend;
  if (local?.total >= weekend.commits && local.weekends >= weekend.weekends && local.weekendCommits / local.total >= weekend.ratio) {
    add("weekend-warrior", "Weekend Warrior", "Monday to Friday is just the loading screen.",
      "Your coding comes alive on weekends.", `${percent(local.weekendCommits / local.total)} of your observed commits fell across ${local.weekends} weekends in ${timeZone}.`,
      local.weekendCommits, weekend.commits * weekend.ratio, over(local.weekendCommits / local.total, weekend.ratio));
  }

  const grave = limits.gravekeeper;
  const repos = gravekeeperCandidates(snapshot, grave);
  if (repos && snapshot.archetypeEvidence?.unreleasedRepos) {
    const inactive = repos.inactive.filter(({ id }) => snapshot.archetypeEvidence.unreleasedRepos.has(id)).length;
    if (inactive / repos.eligible >= grave.ratio) {
      add("repo-gravekeeper", "Repo Gravekeeper", "A few projects went quiet.",
        "Some of the repositories you started had long gaps in visible activity.",
        `${inactive} of ${repos.eligible} eligible projects had no observed activity for at least ${grave.days} days and no public release was found.`,
        inactive, grave.repos * grave.ratio, over(inactive / repos.eligible, grave.ratio));
    }
  }

  const merchant = limits.merchant;
  const merges = snapshot.archetypeEvidence?.merges;
  if (merges?.authored !== undefined && merges.total >= merchant.merges && merges.others >= merchant.others && merges.total >= merchant.ratio * merges.authored) {
    add("merge-merchant", "Merge Merchant", "Your code? Our code.",
      "You spend a significant part of your time integrating other people's work.",
      `You merged ${merges.total} verified PRs, including ${merges.others} from other people, and authored ${merges.authored}.`,
      merges.total, merchant.merges, over(merges.others, merchant.others), merges.complete ? 1 : .8);
  }

  const artifacts = new Map((snapshot.artifacts ?? []).map((item) => [item.id, item]));
  if (completeCommits && commits >= Math.min(limits.refactor.commits, limits.bugs.commits)) {
    const themes = commitActivities.map(({ artifactId }) => artifacts.get(artifactId)?.themes);
    if (themes.every(Boolean)) {
      const refactors = themes.filter(({ refactor }) => refactor).length;
      const fixes = themes.filter(({ bugFix }) => bugFix).length;
      const refactor = limits.refactor;
      if (commits >= refactor.commits && refactors >= refactor.matches && refactors / commits >= refactor.ratio) {
        const prs = (activity.counts.pr_opened ?? 0) > 0 ? snapshot.activities.filter(({ kind, artifactId }) =>
          kind === "pr_opened" && REFACTOR.test(artifacts.get(artifactId)?.title ?? "")).length : 0;
        add("refactor-addict", "Refactor Addict", "It worked perfectly. So naturally, you rewrote it.",
          "You spend a lot of time restructuring and simplifying existing code.", `${refactors} observed commits involved refactoring${prs ? `, alongside ${prs} refactor PRs` : ""}.`,
          refactors, refactor.matches, over(refactors / commits, refactor.ratio));
      }
      const bug = limits.bugs;
      if (commits >= bug.commits && fixes >= bug.matches && fixes / commits >= bug.ratio) {
        add("bug-necromancer", "Bug Necromancer", "Fixed one bug. Resurrected three.",
          "Bug fixes, hotfixes, and reverts account for a large share of your observed work.", `${fixes} observed commits mentioned bug fixes, patches, hotfixes, or reverts.`,
          fixes, bug.matches, over(fixes / commits, bug.ratio));
      }
    }
  }

  const changes = snapshot.archetypeEvidence?.changes;
  if (!completeCommits || !changes) return matches;
  const hopper = limits.hopper;
  const shares = [...changes.languages].sort(([a, x], [b, y]) => y - x || a.localeCompare(b, "en"));
  const lines = shares.reduce((sum, [, count]) => sum + count, 0);
  const [language, largest] = shares[0] ?? [];
  const dominant = lines > 0 ? largest / lines : 0;
  const meaningful = shares.filter(([, count]) => count / lines >= hopper.minimumShare).length;
  if (meaningful >= hopper.languages && dominant <= hopper.maximumShare && changes.repoCount >= hopper.repos) {
    add("stack-hopper", "Stack Hopper", "New framework. New personality.",
      "You move between several languages and technology stacks.", `${meaningful} languages each made up at least ${percent(hopper.minimumShare)} of the lines you changed, counted by each repository's main language.`,
      lines, 5000, over(meaningful, hopper.languages));
  }
  const pony = limits.pony;
  if (commits >= pony.commits && dominant >= pony.ratio) {
    add("one-trick-pony", "One-Trick Pony", "If it can't be built in your language, it shouldn't exist.",
      "One language dominates the code you change.", `${language} accounted for ${percent(dominant)} of the lines you changed, counted by each repository's main language.`,
      largest, 5000, over(dominant, pony.ratio));
  }
  const architect = limits.architect;
  if (commits >= architect.commits && changes.architectureCommits >= architect.matches &&
      changes.architectureCommits / commits >= architect.ratio && changes.categories >= architect.categories) {
    add("the-architect", "The Architect", "Your to-do app has seven microservices.",
      "You spend a large share of your work on infrastructure and project structure.", `${changes.architectureCommits} commit messages mentioned infrastructure work across ${changes.categories} areas, such as CI, containers, or deployment.`,
      changes.architectureCommits, architect.matches, over(changes.architectureCommits / commits, architect.ratio));
  }
  const silent = limits.assassin;
  if (changes.commitSizes.length >= silent.commits && changes.commitSizes.length <= silent.maxCommits &&
      changes.activeMonths >= silent.months && changes.totalLines >= silent.lines && changes.median >= silent.median) {
    add("the-silent-assassin", "The Silent Assassin", "No noise. Just massive pull requests.",
      "You commit less frequently and tend to deliver substantial changes at once.", `${changes.commitSizes.length} commits changed ${changes.totalLines.toLocaleString("en-US")} lines, with a median of ${changes.median} per commit.`,
      changes.totalLines, silent.lines, over(changes.median, silent.median));
  }
  return matches;
}
