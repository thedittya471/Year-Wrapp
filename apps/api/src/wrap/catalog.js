// Versioned card and scene copy. Plain text only; values are inserted as text, never as HTML.
// Bump RULES_VERSION in snapshot.js when anything here changes.

const FMT = new Intl.DateTimeFormat("en-US", { month: "long", day: "numeric", timeZone: "UTC" });
export const day = (iso) => FMT.format(new Date(iso));
const name = (r) => r.fullName;

// route + priority decide the default within a route (lower priority number wins).
// `params`: { repo, repos, dates, openSource, text } built by the rules in select-story.js.
export const CARDS = {
  "wait-i-made-that": { route: "builder", priority: 1, title: "Wait, I Made That?",
    proof: (p) => `Changes to ${name(p.repo)} on ${day(p.dates[0])} and ${day(p.dates[1])}.` },
  "side-quest-had-lore": { route: "builder", priority: 2, title: "Side Quest Had Lore",
    proof: (p) => `Started work in ${p.repos.length} different projects: ${p.repos.map(name).join(", ")}.` },
  "highlight-reel": { route: "builder", priority: 3, title: "The Highlight Reel",
    proof: (p) => p.text },
  "repo-on-standby": { route: "builder", priority: 4, title: "Repo on Standby",
    proof: (p) => `Created ${name(p.repo)} on ${day(p.dates[0])}.` },
  "made-the-credits": { route: "open-source", priority: 1, title: "Made the Credits",
    proof: (p) => `Your pull request on ${name(p.repo)}, ${p.openSource ? "an open-source project" : "a public project"}, was merged on ${day(p.dates[0])}.` },
  "pov-you-hit-send": { route: "open-source", priority: 2, title: "POV: You Hit Send",
    proof: (p) => `Opened a pull request on ${name(p.repo)}, ${p.openSource ? "an open-source project" : "a public project"}, on ${day(p.dates[0])}.` },
  "second-pair-of-eyes": { route: "open-source", priority: 3, title: "Second Pair of Eyes",
    proof: (p) => `Reviewed someone else's pull request on ${name(p.repo)} on ${day(p.dates[0])}.` },
};

// Empty Workshop cards. Different causes need different copy.
export const QUIET = {
  "quiet-window": { title: "The Quiet Window",
    text: (year) => `We could only see part of your ${year} on GitHub. Some activity may be private or couldn't be checked, so we won't guess what's missing.`,
    proof: () => "Only public activity we could check is shown." },
  "episode-zero": { title: "Episode Zero",
    text: (year) => `Your GitHub story starts here. Your account is new in ${year}, so there's no public activity yet.`,
    proof: () => "A brand-new account: the first episode is yet to come." },
  "last-save-found": { title: "Last Save Found",
    text: (year, p) => `No public changes in ${year}, but an older project is still saved: ${name(p.repo)}, created ${p.dates[0].slice(0, 4)}.`,
    proof: (p) => `${name(p.repo)} is still on GitHub, ready to reopen.` },
};
export const NEUTRAL_TEXT = (year) => `No public activity found for ${year}. Pick a project and open the first page whenever you're ready.`;

export const ITEM_TEXT = {
  repo_created: (i) => `${day(i.at)}: you created ${name(i.repo)}.`,
  commit_authored: (i) => `${day(i.at)}: you changed ${name(i.repo)}: “${i.artifact.title}”.`,
  pr_opened: (i) => `${day(i.at)}: you opened a pull request on ${name(i.repo)}: “${i.artifact.title}”.`,
  pr_merged: (i) => `${day(i.at)}: your pull request on ${name(i.repo)} was merged: “${i.artifact.title}”.`,
  issue_opened: (i) => `${day(i.at)}: you opened an issue on ${name(i.repo)}: “${i.artifact.title}”.`,
  review_submitted: (i) => `${day(i.at)}: you submitted a review on ${name(i.repo)}.`,
};
export const ITEM_VISUAL = { repo_created: "repo", commit_authored: "repo", pr_opened: "pr", pr_merged: "pr", issue_opened: "repo", review_submitted: "pr" };
export const HOOK_FACT = (i) => ITEM_TEXT[i.kind](i);
export const HOOK_PLAIN = (year, partialYear) => `Your ${year} on GitHub${partialYear ? ", so far" : ""}.`;
