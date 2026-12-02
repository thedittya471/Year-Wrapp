// Versioned card and scene copy. Plain text only; values are inserted as text, never as HTML.
// Bump RULES_VERSION in snapshot.js when anything here changes.

const FMT = new Intl.DateTimeFormat("en-US", { month: "long", day: "numeric", timeZone: "UTC" });
export const day = (iso) => FMT.format(new Date(iso));
const name = (r) => r.fullName;
const projectType = ({ repo, openSource }) => openSource ? "an open-source project" : (repo.visibility ?? "public") === "public" ? "a public project" : "a private project";

// route + priority decide the default within a route (lower priority number wins).
// `params`: { repo, repos, dates, openSource, text } built by the rules in select-story.js.
export const CARDS = {
  "wait-i-made-that": { route: "builder", priority: 1, title: "Wait, I Made That?",
    proof: (p) => `Changes to ${name(p.repo)} on ${day(p.dates[0])} and ${day(p.dates[1])}.` },
  "side-quest-had-lore": { route: "builder", priority: 2, title: "Side Quest Had Lore",
    proof: (p) => `Worked across ${p.repos.length} different projects: ${p.repos.map(name).join(", ")}.` },
  "highlight-reel": { route: "builder", priority: 3, title: "The Highlight Reel",
    proof: (p) => p.text },
  "repo-on-standby": { route: "builder", priority: 4, title: "Repo on Standby",
    proof: (p) => `Created ${name(p.repo)} on ${day(p.dates[0])}.` },
  "made-the-credits": { route: "open-source", priority: 1, title: "Made the Credits",
    proof: (p) => `Your pull request on ${name(p.repo)}, ${projectType(p)}, was merged on ${day(p.dates[0])}.` },
  "pov-you-hit-send": { route: "open-source", priority: 2, title: "POV: You Hit Send",
    proof: (p) => `Opened a pull request on ${name(p.repo)}, ${projectType(p)}, on ${day(p.dates[0])}.` },
  "second-pair-of-eyes": { route: "open-source", priority: 3, title: "Second Pair of Eyes",
    proof: (p) => `Reviewed someone else's pull request on ${name(p.repo)} on ${day(p.dates[0])}.` },
};

// Empty Workshop cards. Different causes need different copy.
export const QUIET = {
  "quiet-window": { title: "The Quiet Window",
    text: (year) => `We could only see part of your ${year} on GitHub. Some activity may be private or couldn't be checked, so we won't guess what's missing.`,
    proof: ({ connected }) => connected ? "This recap shows the activity we could verify." : "Only public activity we could check is shown." },
  "episode-zero": { title: "Episode Zero",
    text: (year, { connected }) => `Your GitHub story starts here. Your account is new in ${year}, so there's no ${connected ? "" : "public "}activity yet.`,
    proof: () => "A brand-new account: the first episode is yet to come." },
  "last-save-found": { title: "Last Save Found",
    text: (year, p) => `No ${p.connected ? "" : "public "}changes in ${year}, but an older project is still saved: ${name(p.repo)}, created ${p.dates[0].slice(0, 4)}.`,
    proof: (p) => `${name(p.repo)} is still on GitHub, ready to reopen.` },
};
export const NEUTRAL_TEXT = (year, connected) => `No ${connected ? "" : "public "}activity found for ${year}. Pick a project and open the first page whenever you're ready.`;

export const ITEM_TEXT = {
  repo_created: (i) => `${day(i.at)}: you created ${name(i.repo)}.`,
  commit_authored: (i) => `${day(i.at)}: you changed ${name(i.repo)}.`,
  pr_opened: (i) => `${day(i.at)}: you opened a pull request on ${name(i.repo)}.`,
  pr_merged: (i) => `${day(i.at)}: your pull request on ${name(i.repo)} was merged.`,
  issue_opened: (i) => `${day(i.at)}: you opened an issue on ${name(i.repo)}.`,
  review_submitted: (i) => `${day(i.at)}: you submitted a review on ${name(i.repo)}.`,
  release_published: (i) => `${day(i.at)}: you published ${i.artifact.title} in ${name(i.repo)}.`,
};
export const ITEM_VISUAL = { repo_created: "repo", commit_authored: "repo", pr_opened: "pr", pr_merged: "pr", issue_opened: "repo", review_submitted: "pr", release_published: "repo" };
export const HOOK_PLAIN = (year, partialYear) => `Your ${year} on GitHub${partialYear ? ", so far" : ""}.`;

// Initial cutoffs. Keep these fixed within the edition after calibration.
export const ACHIEVEMENT_TIERS = [["Gold", 32], ["Silver", 16], ["Bronze", 8]];

export function describeArchetype(snapshot, activity) {
  const repoOwners = new Map(snapshot.repos.map(({ id, ownerId }) => [id, ownerId]));
  const collaboration = new Set(snapshot.activities
    .filter(({ kind, repoId }) => kind === "review_submitted" || (kind === "pr_merged" && repoOwners.get(repoId) !== snapshot.profile.id))
    .map(({ occurredAt }) => occurredAt.slice(0, 10)));
  const commitsByDay = new Map();
  const commitsByRepo = new Map();
  for (const { kind, occurredAt, repoId } of snapshot.activities) {
    if (kind !== "commit_authored") continue;
    const date = occurredAt.slice(0, 10);
    commitsByDay.set(date, (commitsByDay.get(date) ?? 0) + 1);
    commitsByRepo.set(repoId, (commitsByRepo.get(repoId) ?? 0) + 1);
  }
  const burst = [...commitsByDay.values()].some((count) => count >= 10 && count <= 15);
  const cutoff = Date.parse(snapshot.window.end);
  const latestProject = snapshot.repos.filter(({ ownerId, fork, createdAt }) =>
    ownerId === snapshot.profile.id && !fork && Date.parse(createdAt) < cutoff)
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))[0];
  const creditsAi = latestProject && snapshot.artifacts?.some(({ kind, repoId, aiCoauthor }) =>
    kind === "commit" && repoId === latestProject.id && aiCoauthor);
  const describe = (title, proof) => ({ title, proof });
  const archetypes = [];
  if (creditsAi || burst) {
    archetypes.push(describe("Vibe Coder", "I just know it"));
  }
  const commitThreshold = 100;
  const busyRepos = [...commitsByRepo.values()].filter((count) => count > commitThreshold).length;
  if (busyRepos >= 2) {
    archetypes.push(describe("Commit Spammer", `You authored more than ${commitThreshold} observed commits in each of ${busyRepos} repositories.`));
  }
  if (collaboration.size >= 4 && collaboration.size * 3 >= activity.activeDays) {
    archetypes.push(describe("The Collaborator", `You reviewed work or landed changes in other repositories on ${collaboration.size} observed days.`));
  }
  if (activity.activeWeeks >= 8) {
    archetypes.push(describe("The Steady Builder", `We observed contributions in ${activity.activeWeeks} different weeks.`));
  }
  const [main, ...additional] = archetypes.slice(0, 3);
  const tier = ACHIEVEMENT_TIERS.find(([, threshold]) => activity.activeWeeks >= threshold);
  const rhythm = activity.rhythm;
  const bonus = rhythm?.commitDays >= 12 && rhythm.nightDays * 5 >= rhythm.commitDays * 3
    ? describe("Night Owl", `On ${rhythm.nightDays} of ${rhythm.commitDays} observed commit days, you authored a commit between 10 p.m. and 5 a.m. (${rhythm.timeZone}).`)
    : null;
  return {
    ...(main && { main }),
    ...(additional.length && { additional }),
    ...(bonus && { bonus }),
    ...(tier && { tier: describe(`${tier[0]} Consistency`, `Earned by contributing in at least ${tier[1]} weeks. We observed ${activity.activeWeeks}.`) }),
  };
}
