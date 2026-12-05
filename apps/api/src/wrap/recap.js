import { GithubError } from "../github/client.js";
import { ProfileError } from "../github/discover.js";
import { beforeAccount, wrapCutoff } from "./window.js";

const LANGUAGES = "edges { size node { name } } pageInfo { hasNextPage endCursor }";
const RECAP_QUERY = `query WrapRecap($login: String!, $from: DateTime!, $to: DateTime!, $after: String, $calendar: Boolean!) {
  repositoryOwner(login: $login) {
    __typename id login
    ... on User {
      name avatarUrl createdAt
      contributionsCollection(from: $from, to: $to) @include(if: $calendar) {
        totalCommitContributions
        totalPullRequestContributions
        totalPullRequestReviewContributions
        totalIssueContributions
        contributionCalendar { weeks { contributionDays { date contributionCount } } }
      }
      repositories(first: 100, after: $after, ownerAffiliations: [OWNER], privacy: PUBLIC, orderBy: {field: STARGAZERS, direction: DESC}) {
        nodes { id isFork createdAt pushedAt stargazerCount languages(first: 100) { ${LANGUAGES} } }
        pageInfo { hasNextPage endCursor }
      }
    }
  }
}`;
const LANGUAGES_QUERY = `query WrapLanguages($id: ID!, $after: String!) {
  node(id: $id) { ... on Repository { isPrivate languages(first: 100, after: $after) { ${LANGUAGES} } } }
}`;
const DAY_MS = 86_400_000;
// ponytail: stars and languages cover the 300 most-starred repos, so huge profiles finish before the deadline; page further if the tail matters.
const MAX_REPO_PAGES = 3;

function readPublicDays(html, start, end) {
  const counts = new Map();
  for (const [, attributes, text] of html.matchAll(/<tool-tip\b([^>]*)>\s*((?:[\d,]+|No) contributions?) on [^<]+<\/tool-tip>/gi)) {
    const id = /\bfor="(contribution-day-component-[^"]+)"/.exec(attributes)?.[1];
    const value = Number(text.split(/\s/)[0].replaceAll(",", "").replace(/^No$/i, "0"));
    if (id && Number.isSafeInteger(value)) counts.set(id, value);
  }

  const days = new Map();
  for (const [, attributes] of html.matchAll(/<td\b([^>]*)>/g)) {
    const date = /\bdata-date="(\d{4}-\d{2}-\d{2})"/.exec(attributes)?.[1];
    if (!date || date < start || date >= end) continue;
    const id = /(?:^|\s)id="(contribution-day-component-[^"]+)"/.exec(attributes)?.[1];
    const value = counts.get(id);
    if (value === undefined || days.has(date)) throw new GithubError("bad_response");
    days.set(date, value);
  }

  if (days.size !== (Date.parse(end) - Date.parse(start)) / DAY_MS) throw new GithubError("bad_response");
  return Array.from(days, ([date, contributionCount]) => ({ date, contributionCount }));
}

function calendarStats(days) {
  const months = Array(12).fill(0);
  const weekdays = Array(7).fill(0);
  let total = 0;
  let activeDays = 0;
  let streak = 0;
  let previous = -Infinity;
  let run = 0;
  let streakEnd = null;
  for (const { date, contributionCount } of days.sort((a, b) => a.date.localeCompare(b.date))) {
    if (!contributionCount) continue;
    const at = new Date(`${date}T00:00:00Z`);
    total += contributionCount;
    activeDays++;
    months[at.getUTCMonth()] += contributionCount;
    weekdays[at.getUTCDay()] += contributionCount;
    run = at.getTime() - previous === DAY_MS ? run + 1 : 1;
    previous = at.getTime();
    if (run > streak) {
      streak = run;
      streakEnd = date;
    }
  }
  const streakStart = streakEnd && new Date(Date.parse(streakEnd) - (streak - 1) * DAY_MS).toISOString().slice(0, 10);
  return { contributions: total, activeDays, streak, streakStart, streakEnd, months, weekdays };
}

async function publicCalendarStats(session, login, start, end) {
  const through = new Date(Date.parse(end) - DAY_MS).toISOString().slice(0, 10);
  const html = await session.publicCalendar(login, start, through);
  return calendarStats(readPublicDays(html, start, end));
}

// Last year over the same span (January 1 through November 30), so the comparison is like for like.
async function previousCalendar(session, profile, year) {
  const end = new Date(wrapCutoff(year - 1)).toISOString().slice(0, 10);
  if (profile.createdAt.slice(0, 10) >= end) return calendarStats([]);
  try {
    return await publicCalendarStats(session, profile.login, `${year - 1}-01-01`, end);
  } catch (error) {
    if (!(error instanceof GithubError)) throw error;
    return null;
  }
}

function nextCursor(page) {
  if (!page.hasNextPage) return null;
  if (!page.endCursor) throw new GithubError("bad_response");
  return page.endCursor;
}

export async function collectRecap(session, { username, year, window }) {
  const from = window.start;
  const to = window.empty ? from : new Date(Date.parse(window.end) - 1000).toISOString();
  const load = async (after) => {
    const { data, errors } = await session.graphql(RECAP_QUERY, { login: username, from, to, after, calendar: !after && !window.empty });
    if (errors.length && (data.repositoryOwner || errors.some(({ type }) => type !== "NOT_FOUND"))) throw new GithubError("bad_response");
    return data.repositoryOwner;
  };

  const profile = await load(null);
  if (!profile) throw new ProfileError("USER_NOT_FOUND");
  if (profile.__typename !== "User") throw new ProfileError("ORGANIZATION_HANDLE");
  if (beforeAccount(window, profile.createdAt)) return null;
  if (!window.empty && !profile.contributionsCollection?.contributionCalendar?.weeks) throw new GithubError("bad_response");

  const collection = profile.contributionsCollection;
  const start = from.slice(0, 10);
  const end = window.end.slice(0, 10);
  const activityPromise = window.empty
    ? Promise.resolve({ calendarSource: "public", ...calendarStats([]) })
    : publicCalendarStats(session, profile.login, start, end)
        .then((calendar) => ({ calendarSource: "public", ...calendar }))
        .catch((error) => {
          if (!(error instanceof GithubError)) throw error;
          return {
            calendarSource: "api",
            ...calendarStats(collection.contributionCalendar.weeks.flatMap(({ contributionDays }) => contributionDays)
              .filter(({ date }) => date >= start && date < end)),
          };
        });

  const priorPromise = window.empty ? Promise.resolve(null) : previousCalendar(session, profile, year);

  const reposPromise = (async () => {
    const bytes = new Map();
    const seen = new Set();
    let stars = 0;
    let page = profile.repositories;
    for (let pages = 1; ; pages++) {
      if (!page) throw new GithubError("bad_response");
      for (const repo of page.nodes) {
        if (seen.has(repo.id)) continue;
        seen.add(repo.id);
        stars += repo.stargazerCount;
        // Languages describe this edition: only repositories created before its end and pushed to since it began,
        // so a large repo untouched for years cannot dominate.
        if (repo.isFork || !(repo.pushedAt >= window.start && repo.createdAt < window.end)) continue;
        let languages = repo.languages;
        while (languages) {
          for (const { size, node } of languages.edges) {
            if (size > 0) bytes.set(node.name, (bytes.get(node.name) ?? 0) + size);
          }
          const after = nextCursor(languages.pageInfo);
          if (!after) break;
          const { data, errors } = await session.graphql(LANGUAGES_QUERY, { id: repo.id, after });
          if (errors.length || !data.node?.languages || data.node.isPrivate !== false) throw new GithubError("bad_response");
          languages = data.node.languages;
        }
      }
      const after = nextCursor(page.pageInfo);
      if (!after || pages >= MAX_REPO_PAGES) break;
      page = (await load(after))?.repositories;
    }
    return { bytes, stars };
  })();

  const [activity, { bytes, stars }, maybePrior] = await Promise.all([activityPromise, reposPromise, priorPromise]);

  const ordered = [...bytes].sort(([a, x], [b, y]) => y - x || a.localeCompare(b, "en"));
  const totalBytes = ordered.reduce((sum, [, size]) => sum + size, 0);
  const other = ordered.slice(5).reduce((sum, [, size]) => sum + size, 0);
  const languages = ordered.slice(0, 5).map(([name, size]) => ({ name, percent: (100 * size) / totalBytes }));
  const asOf = new Date(Date.parse(window.end) - DAY_MS).toISOString().slice(0, 10);
  const prior = activity.calendarSource === "public" ? maybePrior : null;
  const title = `Your GitHub Wrap ${year}`;
  return {
    id: profile.id,
    login: profile.login,
    wrap: {
      username: profile.login, year, asOf, route: "recap",
      coverage: { state: "complete", label: window.empty ? "This edition has just started" :
        `${activity.calendarSource === "public" ? "Public GitHub profile" : "GitHub API"} contributions through ${asOf} (UTC)` },
      summary: {
        name: profile.name?.trim() || profile.login, avatarUrl: profile.avatarUrl,
        ...activity, previousCalendar: prior,
        stars, languages, otherPercent: other ? (100 * other) / totalBytes : 0,
        ...(Number.isSafeInteger(collection?.totalCommitContributions) && { commits: collection.totalCommitContributions }),
        ...(Number.isSafeInteger(collection?.totalPullRequestContributions) && { pullRequests: collection.totalPullRequestContributions }),
        ...(Number.isSafeInteger(collection?.totalPullRequestReviewContributions) && { reviews: collection.totalPullRequestReviewContributions }),
        ...(Number.isSafeInteger(collection?.totalIssueContributions) && { issues: collection.totalIssueContributions }),
      },
      scenes: [{ id: "intro", visual: "calendar", text: title, receiptIds: [] }],
      cards: [], receipts: [], defaultCardId: null,
    },
  };
}
