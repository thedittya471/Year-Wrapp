import { day } from "./catalog.js";
import { isComplete } from "./snapshot.js";

const utcDay = (item) => item.at.slice(0, 10);
const interval = (a, b) => (Date.parse(utcDay(b)) - Date.parse(utcDay(a))) / 86_400_000;

// Pick one additional beat whose evidence changes the story.
export function journeyMoment({ items, profile }, snapshot) {
  const commits = items.filter((item) => item.kind === "commit_authored");
  const release = items.find((item) => item.kind === "release_published");
  if (release) return {
    at: release.at, evidence: [release], scene: { visual: "repo", text: "Version one exists.",
      caption: `${release.repo.fullName} · ${release.artifact.title} · ${day(release.at)}` },
  };
  if (snapshot.starterReadme) {
    const { repoId, url, date } = snapshot.starterReadme;
    const commit = commits.findLast((item) => item.repoId === repoId);
    if (commit) return {
      at: date, evidence: [commit], scene: { visual: "repo", text: "Your app graduated. The README didn’t.",
        caption: "The project changed. The React + Vite starter text was still there at this commit.",
        action: { label: "See the README", url } },
    };
  }
  if (!snapshot.restricted && isComplete(snapshot)) {
    const distinct = [...new Map(commits.map((item) => [utcDay(item), item])).values()];
    let streak = 1;
    for (let i = 1; i < distinct.length; i++) {
      const earlier = distinct[i - 1];
      const later = distinct[i];
      const gap = interval(earlier, later);
      if (streak >= 7 && gap === 2) {
        const missed = new Date(Date.parse(utcDay(earlier)) + 86_400_000).toISOString();
        return { at: later.at, evidence: [earlier, later],
          scene: { visual: "calendar", text: `${day(missed)}. Brooo, you okay, baccha?`,
            caption: `${streak} observed commit days straight. One blank square, then you were right back.` } };
      }
      streak = gap === 1 ? streak + 1 : 1;
    }
    const byRepo = new Map();
    for (const commit of commits) {
      const earlier = byRepo.get(commit.repoId);
      if (earlier && interval(earlier, commit) >= 45) {
        return { at: commit.at, evidence: [earlier, commit], scene: { visual: "repo", text: "Plot twist. That repo had another season.",
          caption: `You came back to ${commit.repo.fullName} on ${day(commit.at)}. “${commit.artifact.title || "New commit"}”` } };
      }
      byRepo.set(commit.repoId, commit);
    }
  }
  const reviews = items.filter((item) => item.kind === "review_submitted" && item.repo.ownerId === profile.id);
  if (new Set(reviews.map(utcDay)).size >= 3) return {
    at: reviews.at(-1).at, evidence: [reviews[0], reviews.at(-1)], scene: { visual: "pr",
      text: "You kept the lights on.", caption: `You reviewed other contributors’ work on ${new Set(reviews.map(utcDay)).size} days in your own projects.` },
  };
  const weeks = new Set(commits.map((item) => {
    const date = new Date(utcDay(item));
    date.setUTCDate(date.getUTCDate() - (date.getUTCDay() + 6) % 7);
    return date.toISOString().slice(0, 10);
  }));
  if (weeks.size >= 3) return {
    at: commits.at(-1).at, evidence: [commits[0], commits.at(-1)], scene: { visual: "calendar",
      text: "You made showing up a habit.", caption: `You committed in ${weeks.size} different weeks of the year we could observe.` },
  };
  return null;
}
