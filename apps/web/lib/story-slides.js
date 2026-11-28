export function storySlides(wrap) {
  const { activity, archetypes, scenes } = wrap;
  const [opening, ...moments] = scenes;
  const first = { ...opening, chapter: scenes.length === 1 && !activity?.activeDays ? "base" : "opening" };
  if (first.chapter === "opening" && /^Your \d{4} on GitHub/.test(first.text)) {
    first.text = wrap.route === "open-source" ? "Your work crossed paths." : "The trail begins.";
    if (activity?.repositories > 0) {
      const count = activity.repositories;
      first.caption = `Your ${wrap.year} recap follows public activity across ${count} observed ${count === 1 ? "repository" : "repositories"}.`;
    }
  }
  const extra = [];
  const add = (id, chapter, text, data = {}) => {
    extra.push({ id: `stats-${id}`, chapter, text, receiptIds: [], ...data });
  };

  if (activity?.calendar?.contributions || activity?.activeWeeks > 0) {
    const count = activity.calendar?.contributions;
    add("total", "activity", "Your year in numbers", {
      metric: count ? { value: count, label: "GitHub calendar contributions" } : { value: activity.activeDays, label: "Observed active days" },
      facts: [
        [activity.activeDays, "Active days"], [activity.repositories, "Repos worked in"], [activity.counts?.commit_authored, "Commits"],
        [activity.counts?.pr_opened, "PRs opened"], [activity.counts?.pr_merged, "PRs merged"],
        [activity.counts?.review_submitted, "Reviews"], [activity.counts?.issue_opened, "Issues"],
        [activity.counts?.repo_created, "Repos created"],
      ].filter(([value, label]) => value > 0 && (count || label !== "Active days")),
      caption: `${activity.activeWeeks ?? 0} observed active weeks.${activity.calendar?.restrictedContributions
        ? ` GitHub shows ${activity.calendar.restrictedContributions} restricted contributions as a separate figure.` : ""}`,
    });
  }
  const cadence = activity?.cadence;
  if (cadence?.longestStreak >= 2) add("streak", "cadence", "You kept coming back.", {
    metric: { value: cadence.longestStreak, label: "Consecutive active days" },
    caption: "Your longest run of observed public GitHub activity, measured in UTC.",
  });
  if (cadence?.busiestMonthDays >= 3) {
    const month = new Intl.DateTimeFormat("en", { month: "long", timeZone: "UTC" })
      .format(Date.UTC(wrap.year, cadence.busiestMonth - 1, 1));
    add("season", "season", `You found your stride in ${month}.`, {
      metric: { value: cadence.busiestMonthDays, label: "Active days that month" },
      caption: "One of your busiest months by days with observed public activity, measured in UTC.",
    });
  }
  if (activity?.topRepos?.length) add("repos", "projects", "The places you returned to.", {
    ranking: activity.topRepos.map(({ name, activeDays }) => ({
      name, value: activeDays, detail: `${activeDays} active ${activeDays === 1 ? "day" : "days"}`,
    })),
    caption: "Ranked by active days among the repositories we observed.",
  });
  if (activity?.languages?.length) add("languages", "languages", "Your toolkit took shape.", {
    ranking: activity.languages.map(({ name, repositories }) => ({
      name, value: repositories, detail: `${repositories} ${repositories === 1 ? "repo" : "repos"}`,
    })),
    caption: "Primary languages across the repositories where we saw activity.",
  });
  const created = activity?.counts?.repo_created;
  if (created > 0) add("launches", "launches", "You started something new.", {
    metric: { value: created, label: created === 1 ? "Public repository created" : "Public repositories created" },
    caption: "These are the public repositories we saw you create this year.",
  });
  const support = [
    [activity?.counts?.review_submitted, "Reviews submitted"],
    [activity?.counts?.issue_opened, "Issues opened"],
  ].filter(([value]) => value > 0);
  if (support.length) add("care", "care", "You helped shape the work.", {
    facts: support,
    caption: "Public reviews and issues you contributed to the projects we observed.",
  });
  if (activity?.rhythm?.commitDays && !archetypes?.bonus) add("rhythm", "activity", "You found your rhythm.", {
    caption: `Late-night commits on ${activity.rhythm.nightDays} of ${activity.rhythm.commitDays} observed commit days (${activity.rhythm.timeZone}).`,
  });

  const milestones = moments.map((scene, index) => {
    const chapter = index === moments.length - 1 ? "ending" : scene.visual === "pr" ? "crossing" : "milestone";
    const dated = /^([A-Z][a-z]+ \d{1,2}): (.+)$/.exec(scene.text);
    if (!dated) return { ...scene, chapter };
    return { ...scene, chapter, date: dated[1], text: dated[2][0].toUpperCase() + dated[2].slice(1) };
  });
  const reveals = [archetypes?.main, archetypes?.bonus, archetypes?.tier].filter(Boolean).map(({ title, proof }, i) => ({
    id: `achievement-${i}`, chapter: "ending", text: title, caption: proof, receiptIds: [],
  }));

  // Keep dated evidence in the order chosen by the API before revealing the earned ending.
  return [first, ...extra, ...milestones, ...reveals];
}
