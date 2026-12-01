const MONTH = new Intl.DateTimeFormat("en", { month: "long", timeZone: "UTC" });

export function storySlides(wrap) {
  const slides = wrap.scenes.map((scene, index) => {
    if (scene.visual === "desk") return { ...scene, chapter: "base" };
    if (index === 0) return { ...scene, chapter: wrap.route === "quiet" ? "base" : "opening" };
    const chapter = index === wrap.scenes.length - 1 ? "ending" : scene.visual === "pr" ? "crossing" : "milestone";
    const dated = /^([A-Z][a-z]+ \d{1,2}): (.+)$/.exec(scene.text);
    if (!dated) return { ...scene, chapter };
    return { ...scene, chapter, date: dated[1], text: dated[2][0].toUpperCase() + dated[2].slice(1) };
  });
  if (slides.length === 1) slides.push({ id: "share-card", chapter: "ending", receiptIds: [] });
  const [opening, ...rest] = slides;
  const ending = rest.pop();
  const stats = activityScenes(wrap);
  if (rest.length < 2) return [opening, ...rest, ...stats, ending];

  const lastMoment = rest.at(-1);
  const project = rest.find(({ visual }) => visual === "repo") ?? rest[0];
  const collaboration = rest.findLast(({ visual }) => visual === "pr") ?? lastMoment;
  const rhythm = rest.findLast(({ visual }) => visual === "calendar") ?? lastMoment;
  const after = { projects: project, languages: project, care: collaboration, season: rhythm, cadence: rhythm };
  return [opening,
    ...rest.flatMap((moment) => [moment, ...stats.filter(({ chapter }) => after[chapter] === moment)]),
    ...stats.filter(({ chapter }) => !after[chapter]), ending,
  ];
}

function activityScenes({ activity, archetypes, year, asOf }) {
  const scenes = [];
  const add = (id, chapter, text, data) => {
    scenes.push({ id: `stats-${id}`, chapter, text, receiptIds: [], stat: true, ...data });
  };
  const { activeDays, activeWeeks, repositories, calendar, cadence, counts, languages, topRepos, rhythm } = activity ?? {};

  if (activeDays > 0) add("total", "activity", "Look how far you went.", {
    metric: { value: activeDays, label: "Observed active days" },
    facts: [[activeWeeks, "Active weeks"], [repositories, "Repos worked in"]].filter(([value]) => value > 0),
  });

  if (activeDays > 1 && (cadence?.monthlyActiveDays || cadence?.busiestMonthDays >= 2)) {
    const peak = MONTH.format(Date.UTC(year, cadence.busiestMonth - 1, 1));
    const uniquePeak = cadence.monthlyActiveDays?.filter((days) => days === cadence.busiestMonthDays).length === 1;
    const through = asOf.startsWith(`${year}-`) ? Number(asOf.slice(5, 7)) : asOf < `${year}-01-01` ? 0 : 12;
    add("season", "season", uniquePeak ? `${peak} was your busiest month.` : "Your year had a rhythm.", {
      ...(cadence.monthlyActiveDays
        ? { months: cadence.monthlyActiveDays.slice(0, through), peakDays: cadence.busiestMonthDays }
        : { metric: { value: cadence.busiestMonthDays, label: `Observed active days in ${peak}` } }),
      caption: "Days with observed public activity, grouped by UTC month.",
    });
  }
  if (cadence?.longestStreak >= 2) add("streak", "cadence", "You kept coming back.", {
    metric: { value: cadence.longestStreak, label: "Consecutive active days" },
    caption: "Your longest run of observed public activity, measured in UTC.",
  });

  const actions = [
    [counts?.commit_authored, "Commits"], [counts?.pr_opened, "PRs opened"],
    [counts?.pr_merged, "PRs merged"], [counts?.repo_created, "Repos created"],
    [counts?.release_published, "Releases published"], [counts?.review_submitted, "Reviews"],
    [counts?.issue_opened, "Issues opened"],
  ].filter(([value]) => value > 0);
  const workTitle = counts?.release_published > 1 ? "You shipped new releases."
    : counts?.release_published === 1 ? "You shipped a release."
      : counts?.pr_merged > 0 ? "Your pull requests landed."
        : counts?.commit_authored > 0 ? "Here’s what you built with." : "Here’s how you helped out.";
  if (actions.length) add("work", "care", workTitle, {
    facts: actions,
    caption: "Counted from the public GitHub activity we could verify.",
  });

  if (calendar?.contributions > 0 || calendar?.restrictedContributions > 0) {
    add("calendar", "activity", "The view from GitHub.", {
      metric: { value: calendar.contributions, label: "GitHub calendar contributions" },
      facts: calendar.restrictedContributions > 0 ? [[calendar.restrictedContributions, "Restricted contributions"]] : [],
      caption: "GitHub supplies these calendar figures separately from the public work featured in your story.",
    });
  }
  if (topRepos?.length) add("repos", "projects", topRepos[0].activeDays > 1 ? "The repos you came back to." : "Where your work landed.", {
    ranking: topRepos.map(({ name, activeDays }) => ({
      name, value: activeDays, detail: `${activeDays} active ${activeDays === 1 ? "day" : "days"}`,
    })),
    caption: "Each bar shows the days you worked in that repo.",
  });
  if (languages?.length) add("languages", "languages", languages.length === 1 ? languages[0].name : "Your go-to languages.", {
    ranking: languages.map(({ name, repositories }) => ({
      name, value: repositories, detail: `${repositories} public ${repositories === 1 ? "repo" : "repos"}`,
    })),
    caption: "Ranked by how many repos you worked in listed each as their primary language.",
  });

  if (rhythm?.commitDays > 0) add("rhythm", "cadence", "When you hit commit.", {
    metric: { value: rhythm.nightDays, label: "Late-night commit days" },
    facts: [[rhythm.commitDays, "Observed commit days"]],
    caption: `Between 10 p.m. and 5 a.m., measured in ${rhythm.timeZone}.`,
  });

  const awards = ["main", "bonus", "tier"].filter((kind) => archetypes?.[kind]);
  awards.forEach((kind, index) => {
    const { title, proof } = archetypes[kind];
    add(`achievement-${kind}`, "achievements", title, {
      badge: { kind, proof, number: index + 1, total: awards.length },
    });
  });
  return scenes;
}
