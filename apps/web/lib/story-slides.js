const MILESTONE_DATE = new Intl.DateTimeFormat("en", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" });
const MONTH = new Intl.DateTimeFormat("en", { month: "long", timeZone: "UTC" });
const MAX_SLIDES = 15;

const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const SHORT_DATE = new Intl.DateTimeFormat("en", { month: "short", day: "numeric", timeZone: "UTC" });

export function contributionPeaks({ months, weekdays }) {
  const peak = (values, name) => {
    const count = Math.max(...values);
    return { count, names: count ? values.flatMap((value, index) => value === count ? [name(index)] : []) : [] };
  };
  return {
    month: peak(months, (index) => MONTH.format(Date.UTC(2000, index, 1))),
    weekday: peak(weekdays, (index) => WEEKDAYS[index]),
  };
}

export function languageBreakdown({ languages, otherPercent }) {
  return [...languages, ...(otherPercent > 0 ? [{ name: "Other", percent: otherPercent }] : [])];
}

export function formatPercent(value) {
  return value > 0 && value < 0.01 ? "<0.01%" : `${Number(value.toFixed(2))}%`;
}

export function wrapArchetypes({ main, additional = [], bonus, tier } = {}) {
  const archetypes = new Map();
  for (let entry of [main, ...additional, bonus, tier].filter(Boolean)) {
    if (entry.title === "Night Owl") entry = { ...entry, title: "Midnight Menace" };
    if (tier && (entry === tier || entry.title === "The Steady Builder")) {
      entry = { title: "The Steady Builder", proof: `${tier.title}. ${tier.proof}` };
    }
    if (!archetypes.has(entry.title)) archetypes.set(entry.title, entry);
  }
  return [...archetypes.values()];
}

function recapSlides(wrap) {
  const { year, summary, archetypes, activity } = wrap;
  const { month, weekday } = contributionPeaks(summary);
  const stat = (id, chapter, text, data = {}) => ({ id, chapter, text, receiptIds: [], stat: true, ...data });
  const peakData = ({ count, names }) => ({
    ...(count > 0 && { metric: { value: count, label: count === 1 ? "contribution" : "contributions" } }),
    ...(names.length ? { highlight: names.join(" · ") } : { caption: "No contributions this year yet." }),
  });
  const earned = wrapArchetypes(archetypes);
  const activityDetails = activityScenes(wrap).filter(({ id }) =>
    ["stats-repos", "stats-year-activity", "stats-collaboration"].includes(id));
  const commit = activity?.firstCommit;
  return [
    stat("intro", "opening", `Your GitHub Wrap ${year}`, { visual: "calendar" }),
    stat("profile", "achievements", `Let’s go, ${summary.name}!`, { avatarUrl: summary.avatarUrl, ...(earned.length && { archetypes: earned }) }),
    stat("streak", "season", "Longest contribution streak", {
      metric: { value: summary.streak, label: summary.streak === 1 ? "day in a row" : "days in a row" },
      ...(summary.streakStart && { caption: `${SHORT_DATE.format(new Date(summary.streakStart))} – ${SHORT_DATE.format(new Date(summary.streakEnd))}` }),
    }),
    stat("contributions", "activity", "Your year in contributions", {
      metric: { value: summary.contributions, label: "GitHub contributions" },
    }),
    stat("languages", "languages", "Your top languages", {
      ...(summary.languages.length
        ? { languageShares: languageBreakdown(summary), caption: `Share of code bytes in your public, non-forked repositories pushed to in ${year}.` }
        : { caption: `No code pushed to your public repositories in ${year} yet.` }),
    }),
    stat("month", "season", "Busiest month", peakData(month)),
    stat("weekday", "care", "Busiest day of the week", peakData(weekday)),
    stat("stars", "projects", "Stars across your repositories", {
      metric: { value: summary.stars, label: "Stars" }, caption: "Current stars on all public repositories you own.",
    }),
    ...activityDetails,
    ...(commit ? [{
      id: "first-commit-medal", chapter: "milestone", cardDesign: "medal", receiptIds: [],
      text: "Your first observed commit.", date: MILESTONE_DATE.format(new Date(commit.date)),
      caption: [commit.repo, commit.title].filter(Boolean).join(" · "),
      action: { label: "View commit on GitHub", url: commit.url },
    }] : []),
    stat("share-card", "ending", "Your share card"),
  ];
}

export function storySlides(wrap) {
  if (wrap.summary) return recapSlides(wrap);
  const story = wrap.scenes.map((scene, index) => {
    if (scene.visual === "desk") return { ...scene, chapter: "base" };
    if (index === 0) return { ...scene, chapter: wrap.route === "quiet" ? "base" : "opening" };
    const chapter = index === wrap.scenes.length - 1 ? "ending" : scene.visual === "pr" ? "crossing" : "milestone";
    const dated = /^([A-Z][a-z]+ \d{1,2}): (.+)$/.exec(scene.text);
    if (!dated) return { ...scene, chapter };
    return { ...scene, chapter, date: dated[1], text: dated[2][0].toUpperCase() + dated[2].slice(1) };
  });
  const ending = story.length === 1 ? { id: "share-card", chapter: "ending", receiptIds: [] } : story.pop();
  const slides = activityScenes(wrap);
  if (slides.length) {
    const milestoneUrls = [wrap.activity?.firstCommit?.url, wrap.activity?.firstRelease?.url];
    const distinctReceipts = new Set((wrap.receipts ?? []).filter(({ url }) => !milestoneUrls.includes(url)).map(({ id }) => id));
    const highlight = story.find(({ octoberRun }) => octoberRun) ?? story.find(({ chapter, receiptIds }) =>
      (chapter === "milestone" || chapter === "crossing") && receiptIds.some((id) => distinctReceipts.has(id)));
    if (highlight) slides.push(highlight);
  }
  return [...(slides.length ? slides : story).slice(0, MAX_SLIDES - 1), ending];
}

function activityScenes({ activity, archetypes, asOf, year }) {
  const releaseLabel = "Public releases observed";
  const scenes = [];
  const add = (id, chapter, text, data) => {
    scenes.push({ id: `stats-${id}`, chapter, text, receiptIds: [], stat: true, ...data });
  };
  const earned = wrapArchetypes(archetypes);
  if (earned.length) add("achievements", "achievements", "Your archetypes", { archetypes: earned });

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
      metric: { value: releases, label: releases === 1 ? "Public release observed" : releaseLabel },
    });
  if (counts?.repo_created > 0) add("projects-started", "launches", "Projects you started.", {
    metric: { value: counts.repo_created, label: "Public projects started this year" },
    caption: "Public repositories you created this year, excluding forks.",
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
  const languageRepos = topLanguages.reduce((total, { repositories }) => total + repositories, 0);
  if (topLanguages.length) add("languages", "languages", "Your top languages.", {
    languageShares: topLanguages.map(({ name, repositories }) => ({ name, percent: 100 * repositories / languageRepos })),
    languageLabel: "Languages by share of repositories shown",
    caption: "Share of repositories among the primary languages shown.",
  });
  if (counts?.pr_merged > 0) add("prs-merged", "activity", "Your merged pull requests.", {
    metric: { value: counts.pr_merged, label: "Public PRs merged" },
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
    caption: "Activity observed in public repositories this year.",
  });
  return scenes;
}
