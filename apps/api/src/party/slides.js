const MONTH = new Intl.DateTimeFormat("en", { month: "long", timeZone: "UTC" });
const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

export function extractMemberStats(wrap) {
  const s = wrap.summary;
  const contributions = s.contributions ?? 0;
  const commits = s.commits ?? contributions;
  const activeDays = s.activeDays ?? 0;
  const streak = s.streak ?? 0;
  const stars = s.stars ?? 0;
  const months = s.months ?? Array(12).fill(0);
  const weekdays = s.weekdays ?? Array(7).fill(0);
  const peakMonthCount = Math.max(0, ...months);
  const busiestMonth = peakMonthCount > 0 ? MONTH.format(Date.UTC(2000, months.indexOf(peakMonthCount), 1)) : "—";
  const peakWeekdayCount = Math.max(0, ...weekdays);
  const busiestWeekday = peakWeekdayCount > 0 ? WEEKDAYS[weekdays.indexOf(peakWeekdayCount)] : "—";
  const weekendCount = (weekdays[0] ?? 0) + (weekdays[6] ?? 0);
  const weekendShare = contributions > 0 ? Math.round((weekendCount / contributions) * 100) : 0;
  const weekdayContributions = Math.max(0, contributions - weekendCount);
  const prev = s.previousCalendar?.contributions;
  const yoyGrowth = typeof prev === "number" && prev > 0 ? Math.round(((contributions - prev) / prev) * 100) : null;
  const languages = s.languages ?? [];
  return {
    contributions,
    commits,
    activeDays,
    streak,
    streakStart: s.streakStart ?? null,
    streakEnd: s.streakEnd ?? null,
    stars,
    months,
    weekdays,
    peakMonthCount,
    busiestMonth,
    busiestWeekday,
    weekendShare,
    weekdayContributions,
    yoyGrowth,
    topLanguage: languages[0]?.name ?? null,
    languageCount: languages.length,
    languages,
  };
}

const AWARD_POOL = [
  {
    id: "commit-titan",
    title: "The Commit Titan",
    trophy: "crown",
    accent: "#d9f875",
    metric: (st) => st.commits,
    eligible: (st) => st.commits > 0,
    badge: (st) => `${st.commits.toLocaleString("en-US")} commits`,
    tagline: (st) => `Led the charge with ${st.commits.toLocaleString("en-US")} commits across ${st.activeDays} active days.`,
  },
  {
    id: "unbreakable",
    title: "The Unbreakable",
    trophy: "flame",
    accent: "#ff785c",
    metric: (st) => st.streak,
    eligible: (st) => st.streak > 0,
    badge: (st) => `${st.streak}-day streak`,
    tagline: (st) => `Locked in a ${st.streak}-day streak${st.streakStart ? ` (${st.streakStart} to ${st.streakEnd})` : ""}.`,
  },
  {
    id: "stargazer",
    title: "The Stargazer",
    trophy: "star",
    accent: "#f5ce6b",
    metric: (st) => st.stars,
    eligible: (st) => st.stars > 0,
    badge: (st) => `${st.stars.toLocaleString("en-US")} stars`,
    tagline: (st) => `Collected ${st.stars.toLocaleString("en-US")} public repository stars.`,
  },
  {
    id: "daily-grinder",
    title: "The Daily Grinder",
    trophy: "calendar",
    accent: "#71e6d8",
    metric: (st) => st.activeDays,
    eligible: (st) => st.activeDays > 0,
    badge: (st) => `${st.activeDays} active days`,
    tagline: (st) => `Showed up on ${st.activeDays} separate days this year.`,
  },
  {
    id: "weekend-warrior",
    title: "The Weekend Warrior",
    trophy: "zap",
    accent: "#a1a2f7",
    metric: (st) => st.weekendShare,
    eligible: (st) => st.weekendShare >= 20 && st.contributions > 0,
    badge: (st) => `${st.weekendShare}% weekend`,
    tagline: (st) => `Shipped ${st.weekendShare}% of all contributions on Saturdays and Sundays.`,
  },
  {
    id: "surge-star",
    title: "The Comeback Surge",
    trophy: "rocket",
    accent: "#1ed760",
    metric: (st) => st.yoyGrowth ?? -1,
    eligible: (st) => st.yoyGrowth !== null && st.yoyGrowth > 0,
    badge: (st) => `+${st.yoyGrowth}% YoY`,
    tagline: (st) => `Jumped ${st.yoyGrowth}% in contributions compared to last year.`,
  },
  {
    id: "peak-performer",
    title: "The Burst Mode",
    trophy: "bolt",
    accent: "#ff928b",
    metric: (st) => st.peakMonthCount,
    eligible: (st) => st.peakMonthCount > 0,
    badge: (st) => `${st.busiestMonth} peak`,
    tagline: (st) => `Erupted in ${st.busiestMonth} with ${st.peakMonthCount.toLocaleString("en-US")} contributions.`,
  },
  {
    id: "polyglot",
    title: "The Polyglot",
    trophy: "code",
    accent: "#b6d0f2",
    metric: (st) => st.languageCount,
    eligible: (st) => st.languageCount >= 2,
    badge: (st) => `${st.languageCount} languages`,
    tagline: (st) => `Built across ${st.languageCount} top languages, led by ${st.topLanguage}.`,
  },
  {
    id: "weekday-anchor",
    title: "The Weekday Anchor",
    trophy: "shield",
    accent: "#ffb3b7",
    metric: (st) => st.weekdayContributions,
    eligible: (st) => st.weekdayContributions > 0,
    badge: (st) => `${st.busiestWeekday}s`,
    tagline: (st) => `Anchored the workweek with ${st.busiestWeekday} as peak day.`,
  },
];

const FALLBACK_AWARDS = [
  { id: "fresh-spark", title: "The Fresh Spark", trophy: "spark", accent: "#d9f875" },
  { id: "quiet-shipper", title: "The Quiet Shipper", trophy: "compass", accent: "#71e6d8" },
  { id: "repo-keeper", title: "The Repo Keeper", trophy: "bookmark", accent: "#a1a2f7" },
  { id: "steady-signal", title: "The Steady Signal", trophy: "radio", accent: "#ff785c" },
  { id: "night-shift", title: "The Late-Night Builder", trophy: "moon", accent: "#f5ce6b" },
  { id: "squad-regular", title: "The Squad Regular", trophy: "award", accent: "#1ed760" },
  { id: "code-crafter", title: "The Code Crafter", trophy: "gem", accent: "#ffb3b7" },
];

export function assignPartyAwards(members) {
  const assigned = new Map();

  for (const spec of AWARD_POOL) {
    const candidates = members
      .filter((m) => !assigned.has(m.id) && spec.eligible(m.stats))
      .sort((a, b) => spec.metric(b.stats) - spec.metric(a.stats) || a.username.localeCompare(b.username));
    const winner = candidates[0];
    if (!winner) continue;
    assigned.set(winner.id, {
      id: spec.id,
      title: spec.title,
      trophy: spec.trophy,
      accent: spec.accent,
      badge: spec.badge(winner.stats),
      tagline: spec.tagline(winner.stats),
    });
  }

  let fallbackIndex = 0;
  for (const m of members) {
    if (assigned.has(m.id)) continue;
    const fb = FALLBACK_AWARDS[fallbackIndex % FALLBACK_AWARDS.length];
    fallbackIndex++;
    const st = m.stats;
    const badge = st.topLanguage ? `${st.topLanguage} dev` : st.contributions > 0 ? `${st.contributions} contribs` : "2026 Squad";
    const tagline = st.contributions > 0
      ? `Brought ${st.contributions.toLocaleString("en-US")} contributions${st.topLanguage ? ` and ${st.topLanguage}` : ""} to the party.`
      : "Showed up to the party ready for the next chapter.";
    assigned.set(m.id, { ...fb, badge, tagline });
  }
  return assigned;
}

function buildRanking(members, metricKey, detailFn) {
  return members
    .map((m) => ({
      memberId: m.id,
      username: m.username,
      name: m.name,
      avatarUrl: m.avatarUrl,
      value: m.stats[metricKey] ?? 0,
      ...(detailFn && { detail: detailFn(m.stats) }),
    }))
    .sort((a, b) => b.value - a.value || a.username.localeCompare(b.username));
}

function buildPoll(id, title, question, metricKey, unit, members, { voteDurationMs, revealDurationMs, detailFn } = {}) {
  const ranking = buildRanking(members, metricKey, detailFn);
  const topValue = ranking[0]?.value ?? 0;
  const winners = topValue > 0 ? ranking.filter((r) => r.value === topValue).map((r) => r.username) : [];
  return {
    id,
    type: "party-poll",
    title,
    question,
    metricKey,
    unit,
    revealed: false,
    votes: {},
    ranking,
    winners,
    voteDurationMs,
    revealDurationMs,
  };
}

export const DEFAULT_REEL_TIMINGS = {
  introMs: 4500,
  rankMs: 6000,
  voteMs: 10_000,
  revealMs: 5000,
  peakMonthsMs: 6500,
  awardMs: 7000,
};

export function buildPartySlides(party, timings = DEFAULT_REEL_TIMINGS) {
  const { members, year, name } = party;
  const totals = {
    contributions: members.reduce((sum, m) => sum + m.stats.contributions, 0),
    commits: members.reduce((sum, m) => sum + m.stats.commits, 0),
    stars: members.reduce((sum, m) => sum + m.stats.stars, 0),
    activeDays: members.reduce((sum, m) => sum + m.stats.activeDays, 0),
  };

  const hasStars = members.some((m) => m.stats.stars > 0);
  const awards = assignPartyAwards(members);

  return [
    {
      id: "party-intro",
      type: "party-intro",
      title: name,
      subtitle: `${members.length} ${members.length === 1 ? "builder" : "builders"} · ${year} Wrapped Party`,
      totals,
      durationMs: timings.introMs,
    },
    {
      id: "rank-contributions",
      type: "party-rank",
      title: "Total Contributions",
      subtitle: `How everyone stacked up in ${year}`,
      unit: "contributions",
      rows: buildRanking(members, "contributions", (st) => `${st.activeDays} active days`),
      durationMs: timings.rankMs,
    },
    buildPoll(
      "poll-streak",
      "Longest Streak",
      `Who held the longest ${year} streak?`,
      "streak",
      "days",
      members,
      { voteDurationMs: timings.voteMs, revealDurationMs: timings.revealMs, detailFn: (st) => st.streakStart ? `${st.streakStart} – ${st.streakEnd}` : "" },
    ),
    {
      id: "rank-streak",
      type: "party-rank",
      title: "Streak Leaderboard",
      subtitle: "Longest consecutive contribution runs",
      unit: "days",
      rows: buildRanking(members, "streak", (st) => st.streakStart ? `${st.streakStart} – ${st.streakEnd}` : "No streak"),
      durationMs: timings.rankMs,
    },
    buildPoll(
      "poll-peak-month",
      "Busiest Month",
      "Who was the busiest in a single month?",
      "peakMonthCount",
      "contributions",
      members,
      { voteDurationMs: timings.voteMs, revealDurationMs: timings.revealMs, detailFn: (st) => st.busiestMonth !== "—" ? `in ${st.busiestMonth}` : "" },
    ),
    {
      id: "peak-months",
      type: "party-peak-months",
      title: "Peak Month Breakdown",
      subtitle: "Who was busiest in which month",
      rows: members
        .map((m) => ({
          memberId: m.id,
          username: m.username,
          name: m.name,
          avatarUrl: m.avatarUrl,
          busiestMonth: m.stats.busiestMonth,
          peakMonthCount: m.stats.peakMonthCount,
          months: m.stats.months,
        }))
        .sort((a, b) => b.peakMonthCount - a.peakMonthCount || a.username.localeCompare(b.username)),
      durationMs: timings.peakMonthsMs,
    },
    hasStars
      ? buildPoll("poll-stars", "Most Stars", "Who collected the most repository stars?", "stars", "stars", members, { voteDurationMs: timings.voteMs, revealDurationMs: timings.revealMs })
      : buildPoll("poll-commits", "Most Commits", `Who shipped the most commits in ${year}?`, "commits", "commits", members, { voteDurationMs: timings.voteMs, revealDurationMs: timings.revealMs }),
    ...members.map((m) => {
      const award = awards.get(m.id);
      const st = m.stats;
      return {
        id: `award-${m.username}`,
        type: "party-award",
        title: award.title,
        memberId: m.id,
        username: m.username,
        name: m.name,
        avatarUrl: m.avatarUrl,
        award,
        highlights: [
          { label: "Commits", value: st.commits.toLocaleString("en-US") },
          { label: "Streak", value: `${st.streak} ${st.streak === 1 ? "day" : "days"}` },
          { label: "Active days", value: st.activeDays.toLocaleString("en-US") },
          { label: "Stars", value: st.stars.toLocaleString("en-US") },
        ],
        topLanguage: st.topLanguage,
        durationMs: timings.awardMs,
      };
    }),
    {
      id: "party-finale",
      type: "party-finale",
      title: "Party Finale",
      durationMs: null,
    },
  ];
}
