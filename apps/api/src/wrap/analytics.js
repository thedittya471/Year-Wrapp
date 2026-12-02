const compare = (a, b) => a < b ? -1 : a > b ? 1 : 0;

export function parseTimeZone(value) {
  if (value === undefined) return null;
  if (typeof value !== "string" || !/^[A-Za-z][\w+/.-]{0,63}$/.test(value)) return false;
  try {
    return new Intl.DateTimeFormat("en", { timeZone: value }).resolvedOptions().timeZone;
  } catch {
    return false;
  }
}

function weekOf(iso) {
  const date = new Date(`${iso.slice(0, 10)}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() - (date.getUTCDay() + 6) % 7);
  return date.toISOString().slice(0, 10);
}

function describeCadence(days) {
  const months = Array(12).fill(0);
  let previous = -Infinity;
  let run = 0;
  let longestStreak = 0;
  for (const day of [...days].sort()) {
    const utc = Date.parse(`${day}T00:00:00Z`);
    run = utc - previous === 86_400_000 ? run + 1 : 1;
    longestStreak = Math.max(longestStreak, run);
    months[Number(day.slice(5, 7)) - 1]++;
    previous = utc;
  }
  const busiestMonthDays = Math.max(...months);
  return { longestStreak, busiestMonth: months.indexOf(busiestMonthDays) + 1, busiestMonthDays, monthlyActiveDays: months };
}

export function summarizeActivity(snapshot, timeZone = null) {
  const counts = new Map();
  const seen = new Set();
  const days = new Set();
  const weeks = new Set();
  const repoDays = new Map();
  const commitDays = new Set();
  const nightDays = new Set();
  const repos = new Map(snapshot.repos.map((repo) => [repo.id, repo]));
  const firstByKind = {};
  const local = timeZone && new Intl.DateTimeFormat("en-CA", {
    timeZone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hourCycle: "h23",
  });

  for (const { artifactId, kind, occurredAt, repoId } of snapshot.activities) {
    const key = `${artifactId}|${kind}`;
    if (seen.has(key) || occurredAt < snapshot.window.start || occurredAt >= snapshot.window.end) continue;
    seen.add(key);
    counts.set(kind, (counts.get(kind) ?? 0) + 1);
    const day = occurredAt.slice(0, 10);
    days.add(day);
    weeks.add(weekOf(occurredAt));
    if (!repoDays.has(repoId)) repoDays.set(repoId, new Set());
    repoDays.get(repoId).add(day);

    if (kind === "commit_authored" || kind === "release_published") {
      const first = firstByKind[kind];
      if (!first || occurredAt < first.occurredAt || (occurredAt === first.occurredAt && artifactId < first.artifactId)) {
        firstByKind[kind] = { artifactId, repoId, occurredAt };
      }
    }
    if (local && kind === "commit_authored") {
      const parts = Object.fromEntries(local.formatToParts(new Date(occurredAt)).map(({ type, value }) => [type, value]));
      const localDay = `${parts.year}-${parts.month}-${parts.day}`;
      commitDays.add(localDay);
      if (Number(parts.hour) >= 22 || Number(parts.hour) < 5) nightDays.add(localDay);
    }
  }

  const ranked = [...repoDays].flatMap(([id, dates]) => {
    const repo = repos.get(id);
    return repo ? [{ name: repo.fullName, activeDays: dates.size, language: repo.language ?? null }] : [];
  }).sort((a, b) => b.activeDays - a.activeDays || compare(a.name, b.name));
  const languages = new Map();
  for (const { language } of ranked) {
    if (language) languages.set(language, (languages.get(language) ?? 0) + 1);
  }
  const milestones = {};
  for (const [kind, field] of [["commit_authored", "firstCommit"], ["release_published", "firstRelease"]]) {
    const first = firstByKind[kind];
    if (!first) continue;
    const artifact = snapshot.artifacts?.find(({ id }) => id === first.artifactId);
    const repo = repos.get(first.repoId);
    if (artifact && repo) milestones[field] = {
      date: first.occurredAt.slice(0, 10), repo: repo.fullName, title: artifact.title || "", url: artifact.url,
    };
  }
  return {
    activeDays: days.size, activeWeeks: weeks.size, repositories: repoDays.size, counts: Object.fromEntries(counts),
    topRepos: ranked.slice(0, 5).map(({ name, activeDays }) => ({ name, activeDays })),
    languageCount: languages.size,
    languages: [...languages].sort(([a, x], [b, y]) => y - x || compare(a, b)).slice(0, 5)
      .map(([name, repositories]) => ({ name, repositories })),
    ...milestones,
    ...(snapshot.calendar && { calendar: snapshot.calendar }),
    ...(days.size > 0 && { cadence: describeCadence(days) }),
    ...(local && { rhythm: { timeZone, commitDays: commitDays.size, nightDays: nightDays.size } }),
  };
}
