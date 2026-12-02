const MILESTONE_DATE = new Intl.DateTimeFormat("en", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" });
const MONTH = new Intl.DateTimeFormat("en", { month: "long", timeZone: "UTC" });
const MAX_SLIDES = 15;

export function storySlides(wrap, connected = false) {
  const story = wrap.scenes.map((scene, index) => {
    if (scene.visual === "desk") return { ...scene, chapter: "base" };
    if (index === 0) return { ...scene, chapter: wrap.route === "quiet" ? "base" : "opening" };
    const chapter = index === wrap.scenes.length - 1 ? "ending" : scene.visual === "pr" ? "crossing" : "milestone";
    const dated = /^([A-Z][a-z]+ \d{1,2}): (.+)$/.exec(scene.text);
    if (!dated) return { ...scene, chapter };
    return { ...scene, chapter, date: dated[1], text: dated[2][0].toUpperCase() + dated[2].slice(1) };
  });
  const ending = story.length === 1 ? { id: "share-card", chapter: "ending", receiptIds: [] } : story.pop();
  const slides = activityScenes(wrap, connected);
  if (slides.length) {
    const milestoneUrls = [wrap.activity?.firstCommit?.url, wrap.activity?.firstRelease?.url];
    const distinctReceipts = new Set((wrap.receipts ?? []).filter(({ url }) => !milestoneUrls.includes(url)).map(({ id }) => id));
    const highlight = story.find(({ octoberRun }) => octoberRun) ?? story.find(({ chapter, receiptIds }) =>
      (chapter === "milestone" || chapter === "crossing") && receiptIds.some((id) => distinctReceipts.has(id)));
    if (highlight) slides.push(highlight);
  }
  return [...(slides.length ? slides : story).slice(0, MAX_SLIDES - 1), ending];
}

function activityScenes({ activity, archetypes, asOf, year, organizations }, connected) {
  const releaseLabel = connected ? "Releases observed" : "Public releases observed";
  const scenes = [];
  const add = (id, chapter, text, data) => {
    scenes.push({ id: `stats-${id}`, chapter, text, receiptIds: [], stat: true, ...data });
  };
  const { main, additional = [], bonus, tier } = archetypes ?? {};
  const badges = [
    ...[main, ...additional].filter(Boolean).map((badge) => ({ ...badge, kind: "main" })),
    ...(bonus ? [{ ...bonus, kind: "bonus" }] : []),
    ...(tier ? [{ ...tier, kind: "tier" }] : []),
  ];
  if (badges.length) add("achievements", "achievements", "Your archetypes", { badges });

  const { activeDays, activeWeeks, cadence, counts, firstCommit, firstRelease, languageCount, languages = [], topRepos = [] } = activity ?? {};
  const milestone = ({ date, repo, title, url }, label) => ({
    caption: [MILESTONE_DATE.format(new Date(date)), repo, title].filter(Boolean).join(" · "),
    action: { label, url },
  });
  if (firstCommit) add("first-commit", "activity", "Your first observed commit.", milestone(firstCommit, "View commit on GitHub"));
  const releases = counts?.release_published ?? 0;
  if (firstRelease || releases > 0) add("first-release", "launches",
    releases === 1 ? "Congrats on your first release this year!" : "Your first observed release this year.",
    firstRelease ? {
      ...milestone(firstRelease, "View release on GitHub"),
      ...(releases > 1 && { facts: [[releases, `${releaseLabel} this year`]] }),
    } : {
      metric: { value: releases, label: releases === 1 ? (connected ? "Release observed" : "Public release observed") : releaseLabel },
    });
  if (counts?.repo_created > 0) add("projects-started", "launches", "Projects you started.", {
    metric: { value: counts.repo_created, label: connected ? "Projects started this year" : "Public projects started this year" },
    caption: connected ? "Repositories you created this year, excluding forks." : "Public repositories you created this year, excluding forks.",
  });
  const projects = topRepos.filter(({ activeDays }) => activeDays > 0).slice(0, 3);
  if (projects.length) add("repos", "projects", "Your top projects.", {
    ranking: projects.map(({ name, activeDays }) => ({ name, detail: `${activeDays} active ${activeDays === 1 ? "day" : "days"}` })),
    caption: "Ranked by days with observed activity.",
  });
  const observedLanguages = languageCount ?? languages.length;
  if (observedLanguages > 0) add("language-count", "languages", "Languages you used.", {
    metric: { value: observedLanguages, label: observedLanguages === 1 ? "Primary language observed" : "Primary languages observed" },
    caption: "Counted from the primary languages of repositories you worked in.",
  });
  const topLanguages = languages.filter(({ repositories }) => repositories > 0).slice(0, 3);
  if (topLanguages.length) add("languages", "languages", "Your top languages.", {
    ranking: topLanguages.map(({ name, repositories }) => ({ name, detail: `${repositories} ${connected ? "" : "public "}${repositories === 1 ? "repo" : "repos"}` })),
    caption: "Ranked by how many repositories listed each as their primary language.",
  });
  if (counts?.pr_merged > 0) add("prs-merged", "activity", "Your merged pull requests.", {
    metric: { value: counts.pr_merged, label: connected ? "PRs merged" : "Public PRs merged" },
    caption: "Your pull requests that we observed merging this year, including ones opened earlier.",
  });
  if (activeDays > 0) {
    const through = asOf.startsWith(`${year}-`) ? Number(asOf.slice(5, 7)) : asOf < `${year}-01-01` ? 0 : 12;
    const months = cadence?.monthlyActiveDays?.slice(0, through);
    const peak = cadence && MONTH.format(Date.UTC(year, cadence.busiestMonth - 1, 1));
    const tied = months?.filter((days) => days === cadence.busiestMonthDays).length > 1;
    add("year-activity", "season", "Your year in activity.", {
      months,
      facts: [[activeDays, "Active days"], [activeWeeks, "Active weeks"], [cadence?.longestStreak, "Longest streak in days"],
        [counts?.commit_authored, "Commits"]].filter(([count]) => count > 0),
      caption: peak && (tied
        ? `Your busiest months each had ${cadence.busiestMonthDays} observed active days.`
        : `${peak} was your busiest month, with ${cadence.busiestMonthDays} observed active ${cadence.busiestMonthDays === 1 ? "day" : "days"}.`),
    });
  }
  const collaboration = [[counts?.pr_opened, "PRs opened"], [counts?.review_submitted, "Reviews submitted"],
    [counts?.issue_opened, "Issues filed"]].filter(([count]) => count > 0);
  if (collaboration.length) add("collaboration", "care", "How you collaborated.", {
    facts: collaboration,
    caption: connected ? "Activity observed in repositories GitHub authorized for this recap." : "Activity observed in public repositories this year.",
  });
  if (connected && organizations?.length) add("organizations", "care", "Your GitHub organizations.", {
    metric: { value: organizations.length, label: organizations.length === 1 ? "Organization visible to Wrapped" : "Organizations visible to Wrapped" },
    caption: organizations.slice(0, 3).join(" · "),
  });
  return scenes;
}
