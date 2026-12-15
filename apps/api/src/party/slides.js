const MONTH = new Intl.DateTimeFormat("en", { month: "long", timeZone: "UTC" });
const DAY = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
const shortDay = (iso) => DAY.format(new Date(iso));
const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

export function extractMemberStats(wrap) {
  const s = wrap.summary;
  const contributions = s.contributions ?? 0;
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
    id: "contribution-titan",
    title: "The Contribution Titan",
    trophy: "crown",
    accent: "#d9f875",
    metric: (st) => st.contributions,
    eligible: (st) => st.contributions > 0,
    badge: (st) => `${st.contributions.toLocaleString("en-US")} contributions`,
    tagline: (st) => `Led the charge with ${st.contributions.toLocaleString("en-US")} contributions across ${st.activeDays} active days.`,
  },
  {
    id: "unbreakable",
    title: "The Unbreakable",
    trophy: "flame",
    accent: "#ff785c",
    metric: (st) => st.streak,
    eligible: (st) => st.streak > 0,
    badge: (st) => `${st.streak}-day streak`,
    tagline: (st) => `Locked in a ${st.streak}-day streak${st.streakStart ? ` (${shortDay(st.streakStart)} – ${shortDay(st.streakEnd)})` : ""}.`,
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

// place 1 asks who led; place 2 asks who came second (the next distinct value below the top).
function buildPoll(id, title, question, metricKey, unit, members, { voteDurationMs, revealDurationMs, detailFn, place = 1 } = {}) {
  const ranking = buildRanking(members, metricKey, detailFn);
  const values = [...new Set(ranking.map((r) => r.value))].filter((v) => v > 0);
  const target = values[place - 1];
  const winners = target === undefined ? [] : ranking.filter((r) => r.value === target).map((r) => r.username);
  return {
    id,
    type: "party-poll",
    title,
    question,
    metricKey,
    unit,
    place,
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
  rankMs: 7000,
  voteMs: 10_000,
  revealMs: 5000,
  awardMs: 7000,
};

const rankSlide = (id, title, subtitle, unit, rows, durationMs) => ({ id, type: "party-rank", title, subtitle, unit, rows, durationMs });

// Reel: welcome -> squad totals -> contributions race -> streak poll + rank -> busiest-month poll(s) + rank
// -> stars rank -> one trophy per member -> finale (downloads live there).
export function buildPartySlides(party, timings = DEFAULT_REEL_TIMINGS) {
  const { members, year, name } = party;
  const sum = (key) => members.reduce((total, m) => total + m.stats[key], 0);
  const totals = { contributions: sum("contributions"), stars: sum("stars"), activeDays: sum("activeDays") };
  const awards = assignPartyAwards(members);
  const poll = (id, title, question, metricKey, unit, opts) =>
    buildPoll(id, title, question, metricKey, unit, members, { voteDurationMs: timings.voteMs, revealDurationMs: timings.revealMs, ...opts });
  const streakDetail = (st) => st.streakStart ? `${shortDay(st.streakStart)} – ${shortDay(st.streakEnd)}` : "No streak";
  const monthDetail = (st) => st.busiestMonth !== "—" ? `in ${st.busiestMonth}` : "No busy month";
  const contributionRows = buildRanking(members, "contributions", (st) => `${st.activeDays} active days`)
    .map((row) => ({ ...row, months: members.find((m) => m.id === row.memberId).stats.months }));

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
      id: "party-welcome",
      type: "party-intro",
      variant: "how",
      title: "Here's how it works",
      subtitle: `${year} Wrapped Party`,
      durationMs: timings.introMs,
    },
    rankSlide("rank-contributions", "Total Contributions", `The ${year} race, month by month`, "contributions", contributionRows, timings.rankMs),
    poll("poll-streak", "Longest Streak", `Who held the longest ${year} streak?`, "streak", "days", { detailFn: streakDetail }),
    rankSlide("rank-streak", "Streak Leaderboard", "Longest consecutive contribution runs", "days", buildRanking(members, "streak", streakDetail), timings.rankMs),
    poll("poll-peak-month", "Busiest Month", "Who had the busiest single month?", "peakMonthCount", "contributions", { detailFn: monthDetail }),
    ...(members.length > 3
      ? [poll("poll-peak-month-2", "Busiest Month · Runner-up", "Who had the second-busiest month?", "peakMonthCount", "contributions", { detailFn: monthDetail, place: 2 })]
      : []),
    rankSlide("rank-peak-month", "Busiest Month Leaderboard", "Most contributions in a single month", "contributions", buildRanking(members, "peakMonthCount", monthDetail), timings.rankMs),
    rankSlide("rank-stars", "Most Stars", "Public repository stars collected", "stars", buildRanking(members, "stars"), timings.rankMs),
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
          { label: "Contributions", value: st.contributions.toLocaleString("en-US") },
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
