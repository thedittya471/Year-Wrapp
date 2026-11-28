export function storySlides(wrap) {
  const { activity, archetypes } = wrap;
  if (!activity) return wrap.scenes;
  const extra = [];
  const add = (id, visual, text, data = {}) => extra.push({ id: `stats-${id}`, visual, text, receiptIds: [], ...data });
  if (activity.calendar?.contributions || activity.activeWeeks > 0) {
    const count = activity.calendar?.contributions;
    add("total", "calendar", "Your year in numbers", {
      metric: count ? { value: count, label: "GitHub calendar contributions" } : { value: activity.activeDays, label: "Observed active days" },
      caption: `${activity.activeWeeks ?? 0} observed active weeks.${activity.calendar?.restrictedContributions
        ? ` GitHub separately reports ${activity.calendar.restrictedContributions} restricted contributions.` : ""}`,
    });
  }
  if (activity.topRepos?.length) add("repos", "repo", "Where you showed up", {
    ranking: activity.topRepos.map(({ name, activeDays }) => ({ name, detail: `${activeDays} active ${activeDays === 1 ? "day" : "days"}` })),
    caption: "Ranked by active days among the repositories we observed.",
  });
  if (activity.languages?.length) add("languages", "pr", "Your repository languages", {
    ranking: activity.languages.map(({ name, repositories }) => ({ name, detail: `${repositories} ${repositories === 1 ? "repo" : "repos"}` })),
    caption: "Primary languages across the repositories where we saw activity.",
  });
  if (activity.rhythm?.commitDays && !archetypes?.bonus) add("rhythm", "calendar", "Your contribution rhythm", {
    caption: `Late-night commits on ${activity.rhythm.nightDays} of ${activity.rhythm.commitDays} observed commit days (${activity.rhythm.timeZone}).`,
  });
  const reveals = [archetypes?.main, archetypes?.bonus, archetypes?.tier].filter(Boolean).map(({ title, proof }, i) => ({
    id: `achievement-${i}`, visual: "calendar", text: title, caption: proof, receiptIds: [],
  }));
  return [wrap.scenes[0], ...extra, ...wrap.scenes.slice(1), ...reveals];
}
