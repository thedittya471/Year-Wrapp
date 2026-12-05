// Archetype evidence from GraphQL only: no REST and no search API, so a lookup costs a few GraphQL points
// instead of hundreds of REST calls. Builds the snapshot shape that wrap/archetypes.js and wrap/catalog.js read.
import { GithubError } from "./client.js";
import { creditsAiCoauthor, title } from "./projects.js";
import { ARCHETYPE_THRESHOLDS, commitThemes, gravekeeperCandidates } from "../wrap/archetypes.js";

const DAY = 86_400_000;
const BATCH = 4; // repositories per history query: 8 busy repositories can exceed GitHub's 10 s GraphQL limit
const REPO = "id nameWithOwner url isFork isPrivate createdAt primaryLanguage { name } owner { id }";

// GitHub resolves the fields of one query in sequence, so busy profiles time out on one big query.
// Each part is its own query (about 1 point each), all sent in parallel.
const userQuery = (name, body, contributions = true) => `query ${name}($login: String!${contributions ? ", $from: DateTime!, $to: DateTime!" : ""}) {
  repositoryOwner(login: $login) { __typename ... on User { id login createdAt ${contributions ? `contributionsCollection(from: $from, to: $to) { ${body} }` : body} } }
}`;
export const ARCHETYPE_QUERIES = {
  commits: userQuery("WrapArchetypeCommits", `hasAnyRestrictedContributions
    commitContributionsByRepository(maxRepositories: 100) { contributions { totalCount } repository { ${REPO} } }`),
  pullRequests: userQuery("WrapArchetypePullRequests",
    `pullRequestContributions(first: 100) { totalCount nodes { pullRequest { id title url createdAt mergedAt repository { ${REPO} } } } }`),
  reviews: userQuery("WrapArchetypeReviews",
    `pullRequestReviewContributions(first: 100) { totalCount nodes { occurredAt pullRequestReview { id } repository { ${REPO} } } }`),
  issues: userQuery("WrapArchetypeIssues",
    `issueContributions(first: 100) { totalCount nodes { occurredAt issue { id repository { ${REPO} } } } }`),
  repos: userQuery("WrapArchetypeRepos", `repositories(first: 100, ownerAffiliations: [OWNER], privacy: PUBLIC, orderBy: {field: CREATED_AT, direction: DESC}) {
    totalCount nodes { ${REPO} pushedAt updatedAt isArchived releases(first: 1, orderBy: {field: CREATED_AT, direction: ASC}) { totalCount nodes { publishedAt } } }
  }`, false),
};

export function historyQuery(count) {
  const vars = Array.from({ length: count }, (_, i) => `$r${i}: ID!, $c${i}: String`).join(", ");
  const repos = Array.from({ length: count }, (_, i) => `r${i}: node(id: $r${i}) { ... on Repository { defaultBranchRef { target { ... on Commit {
    history(first: 100, after: $c${i}, author: $author, since: $since, until: $until) {
      pageInfo { hasNextPage endCursor } nodes { oid authoredDate message additions deletions }
    } } } } } }`).join("\n  ");
  return `query WrapHistory($author: CommitAuthor!, $since: GitTimestamp!, $until: GitTimestamp!, ${vars}) {\n  ${repos}\n}`;
}

const MERGES_QUERY = `query WrapMerges($merged: String!, $authored: String!, $after: String) {
  authored: search(query: $authored, type: ISSUE, first: 1) { issueCount }
  merges: search(query: $merged, type: ISSUE, first: 100, after: $after) {
    issueCount pageInfo { hasNextPage endCursor }
    nodes { ... on PullRequest { id mergedAt author { __typename login } mergedBy { __typename login } repository { isPrivate } } }
  }
}`;

// ponytail: infrastructure work is read from commit messages, not changed file paths (those need one REST call per commit).
const ARCHITECTURE = [
  ["containers", /\b(?:docker\w*|compose|containers?)\b/i],
  ["kubernetes", /\b(?:k8s|kubernetes|helm)\b/i],
  ["ci", /\b(?:ci|github actions|workflows?|pipelines?|jenkins|circleci)\b/i],
  ["iac", /\b(?:terraform|pulumi|cloudformation|ansible|infra(?:structure)?)\b/i],
  ["database", /\b(?:migrations?|schema)\b/i],
  ["proxy", /\b(?:nginx|caddy|reverse proxy)\b/i],
  ["monorepo", /\b(?:monorepo|workspaces?|turborepo|nx)\b/i],
  ["deployment", /\b(?:deploy\w*|vercel|netlify|heroku|fly\.io)\b/i],
  ["architecture-docs", /\b(?:adr|architecture)\b/i],
];
const MERGE = /^Merge (?:pull request|branch|remote-tracking branch) /;

const record = (r) => ({ id: r.id, ownerId: r.owner.id, fullName: r.nameWithOwner, url: r.url, visibility: "public",
  fork: r.isFork, createdAt: r.createdAt, language: r.primaryLanguage?.name ?? null });
const state = (source, reason) => (reason ? { source, state: "incomplete", reason } : { source, state: "complete" });
const isComplete = (snapshot, source) => snapshot.coverage.some((c) => c.source === source && c.state === "complete");

async function verifiedMerges(session, { login, window, external }, { maxPages = 2, maxExternalRepos = 3 } = {}) {
  const range = `${window.start}..${new Date(Date.parse(window.end) - 1000).toISOString()}`;
  const merged = `is:pr is:public is:merged merged:${range}`;
  const authored = `is:pr is:public created:${range} author:${login}`;
  const scopes = [`user:${login}`, ...external.slice(0, maxExternalRepos).map(({ fullName }) => `repo:${fullName}`)];
  const confirmed = new Map();
  let authoredCount;
  const complete = await Promise.all(scopes.map(async (scope) => {
    let after = null;
    for (let page = 0; page < maxPages; page++) {
      let response;
      try {
        response = await session.graphql(MERGES_QUERY, { merged: `${merged} ${scope}`, authored, after });
      } catch (error) {
        if (!(error instanceof GithubError)) throw error;
        return false;
      }
      const { data, errors } = response;
      const results = data.merges;
      if (errors.length || !Array.isArray(results?.nodes) || !results.pageInfo || !Number.isSafeInteger(data.authored?.issueCount)) return false;
      authoredCount = data.authored.issueCount;
      for (const pr of results.nodes) {
        if (pr?.repository?.isPrivate !== false || pr.mergedBy?.__typename !== "User" ||
            pr.mergedBy.login?.toLowerCase() !== login.toLowerCase() || !pr.id || !pr.mergedAt) continue;
        if (!(pr.mergedAt >= window.start && pr.mergedAt < window.end) || pr.author?.__typename === "Bot") continue;
        confirmed.set(pr.id, pr.author?.__typename === "User" && typeof pr.author.login === "string" && pr.author.login.toLowerCase() !== login.toLowerCase());
      }
      if (!results.pageInfo.hasNextPage) return results.issueCount <= 1000;
      if (!results.pageInfo.endCursor || results.pageInfo.endCursor === after) return false;
      after = results.pageInfo.endCursor;
    }
    return false;
  }));
  if (authoredCount === undefined) return null;
  return { total: confirmed.size, others: [...confirmed.values()].filter(Boolean).length, authored: authoredCount,
    complete: complete.every(Boolean) && external.length <= maxExternalRepos };
}

// Line counts come from GraphQL commit additions/deletions; a commit's language is its repository's primary language.
function changesFrom(snapshot) {
  if (!["projects", "discovery", "owned_repos"].every((source) => isComplete(snapshot, source))) return null;
  const commits = snapshot.artifacts.filter(({ kind }) => kind === "commit");
  if (!commits.length || commits.some(({ lines }) => lines === undefined)) return null;
  const repos = new Map(snapshot.repos.map((repo) => [repo.id, repo]));
  const languages = new Map();
  const categories = new Set();
  const activeMonths = new Set();
  const changedRepos = new Set();
  const commitSizes = [];
  let architectureCommits = 0;
  for (const commit of commits) {
    const language = repos.get(commit.repoId)?.language;
    if (language && commit.lines > 0) {
      languages.set(language, (languages.get(language) ?? 0) + commit.lines);
      changedRepos.add(commit.repoId);
    }
    if (commit.infra.length) architectureCommits++;
    for (const category of commit.infra) categories.add(category);
    if (!commit.merge && commit.lines > 0) {
      commitSizes.push(commit.lines);
      activeMonths.add(commit.occurredAt.slice(0, 7));
    }
  }
  commitSizes.sort((a, b) => a - b);
  const mid = Math.floor(commitSizes.length / 2);
  const median = commitSizes.length % 2 ? commitSizes[mid] : ((commitSizes[mid - 1] ?? 0) + (commitSizes[mid] ?? 0)) / 2;
  return { languages, repoCount: changedRepos.size, architectureCommits, categories: categories.size,
    commitSizes, totalLines: commitSizes.reduce((sum, size) => sum + size, 0), activeMonths: activeMonths.size, median };
}

function unreleasedRepos(snapshot, releases, limits) {
  const unreleased = new Set();
  for (const repo of gravekeeperCandidates(snapshot, limits)?.inactive ?? []) {
    const found = releases.get(repo.id);
    if (found && !(found.totalCount > 0 && found.nodes?.[0]?.publishedAt < snapshot.window.end)) unreleased.add(repo.id);
  }
  return unreleased;
}

/**
 * One profile query, then batched default-branch histories and merge searches in parallel.
 * Returns a snapshot with archetypeEvidence for describeArchetype(). Throws GithubError when the profile is unusable.
 */
export async function collectArchetypeSnapshot(session, { username, window, timeZone, maxRepos = 32, maxPages = 5, thresholds = ARCHETYPE_THRESHOLDS }) {
  const to = new Date(Date.parse(window.end) - 1000).toISOString();
  const errors = [];
  const load = async (name) => {
    const { data, errors: problems } = await session.graphql(ARCHETYPE_QUERIES[name], name === "repos" ? { login: username } : { login: username, from: window.start, to });
    if (problems.length) errors.push(name);
    return data.repositoryOwner?.__typename === "User" ? data.repositoryOwner : null;
  };
  // Commits are required; any other part may fail and is then reported as incomplete coverage.
  const optional = (name) => load(name).catch((error) => { if (!(error instanceof GithubError)) throw error; errors.push(name); return null; });
  const [user, ...parts] = await Promise.all([load("commits"), ...["pullRequests", "reviews", "issues", "repos"].map(optional)]);
  const [pullRequests, reviews, issues, ownedPart] = parts;
  if (!Array.isArray(user?.contributionsCollection?.commitContributionsByRepository)) throw new GithubError("bad_response");
  const cc = { ...user.contributionsCollection, ...pullRequests?.contributionsCollection, ...reviews?.contributionsCollection, ...issues?.contributionsCollection };
  const owned = ownedPart?.repositories?.nodes ? ownedPart.repositories : null;

  const inWindow = (iso) => iso >= window.start && iso < window.end;
  const repos = new Map();
  const add = (r, extra) => {
    if (r?.isPrivate !== false || !r.owner) return null; // only explicitly public repos
    repos.set(r.id, { ...record(r), ...repos.get(r.id), ...extra });
    return repos.get(r.id);
  };
  const artifacts = [];
  const activities = [];
  const activity = (artifactId, repoId, kind, occurredAt) => occurredAt && inWindow(occurredAt) && activities.push({ artifactId, repoId, kind, occurredAt });

  const releases = new Map();
  for (const r of owned?.nodes ?? []) {
    const repo = add(r, { pushedAt: r.pushedAt, updatedAt: r.updatedAt, archived: r.isArchived });
    if (!repo || repo.ownerId !== user.id) continue;
    releases.set(repo.id, r.releases);
    if (!repo.fork) activity(repo.id, repo.id, "repo_created", repo.createdAt);
  }
  for (const { pullRequest: pr } of cc.pullRequestContributions?.nodes ?? []) {
    const repo = add(pr?.repository);
    if (!repo) continue;
    artifacts.push({ id: pr.id, kind: "pr", repoId: repo.id, title: pr.title, url: pr.url, mergedAt: pr.mergedAt });
    activity(pr.id, repo.id, "pr_opened", pr.createdAt);
    activity(pr.id, repo.id, "pr_merged", pr.mergedAt);
  }
  for (const { occurredAt, pullRequestReview, repository } of cc.pullRequestReviewContributions?.nodes ?? []) {
    const repo = add(repository);
    if (repo && pullRequestReview) activity(pullRequestReview.id, repo.id, "review_submitted", occurredAt);
  }
  for (const { occurredAt, issue } of cc.issueContributions?.nodes ?? []) {
    const repo = add(issue?.repository);
    if (repo) activity(issue.id, repo.id, "issue_opened", occurredAt);
  }

  const commitRepos = cc.commitContributionsByRepository.map(({ repository }) => add(repository)).filter(Boolean);
  const active = new Set([...activities.map(({ repoId }) => repoId), ...commitRepos.map(({ id }) => id)]);
  const external = [...repos.values()].filter(({ id, ownerId }) => ownerId !== user.id && active.has(id));
  const merges = verifiedMerges(session, { login: user.login, window, external });

  // Commits: author-filtered default-branch history, a day either side when a time zone shifts local dates.
  const since = timeZone ? new Date(Date.parse(window.start) - DAY).toISOString() : window.start;
  const until = timeZone ? new Date(Date.parse(window.end) + DAY).toISOString() : window.end;
  const problems = commitRepos.length > maxRepos ? ["repo_cap"] : [];
  // Past the repo cap, commit coverage is incomplete anyway: two pages still show Commit Spammer, deeper paging only adds latency.
  const pageCap = problems.length ? Math.min(2, maxPages) : maxPages;
  const boundaryCommits = [];
  const seen = new Set();
  let pending = commitRepos.slice(0, maxRepos).map((repo) => ({ repo, after: null, page: 1 }));
  while (pending.length) {
    const batches = [];
    for (let i = 0; i < pending.length; i += BATCH) batches.push(pending.slice(i, i + BATCH));
    const pages = await Promise.all(batches.map(async (batch) => {
      const variables = { author: { id: user.id }, since, until };
      batch.forEach(({ repo, after }, i) => Object.assign(variables, { [`r${i}`]: repo.id, [`c${i}`]: after }));
      let out;
      try {
        out = await session.graphql(historyQuery(batch.length), variables);
      } catch (error) {
        if (!(error instanceof GithubError)) throw error;
        problems.push(error.reason);
        return [];
      }
      if (out.errors.length) problems.push("graphql_errors");
      return batch.map((item, i) => ({ item, node: out.data[`r${i}`] }));
    }));
    pending = [];
    for (const { item, node } of pages.flat()) {
      if (!node) { problems.push("inaccessible_repo"); continue; }
      const history = node.defaultBranchRef?.target?.history;
      if (!history) continue; // empty repository
      for (const c of history.nodes ?? []) {
        if (!c?.oid || !c.authoredDate) continue;
        const occurredAt = new Date(c.authoredDate).toISOString();
        if (!inWindow(occurredAt)) { boundaryCommits.push({ occurredAt }); continue; }
        const id = `${item.repo.id}:${c.oid}`;
        if (seen.has(id)) continue;
        seen.add(id);
        const message = typeof c.message === "string" ? c.message : "";
        const lines = Number.isSafeInteger(c.additions) && Number.isSafeInteger(c.deletions) ? c.additions + c.deletions : undefined;
        artifacts.push({ id, kind: "commit", repoId: item.repo.id, url: `${item.repo.url}/commit/${c.oid}`, title: title(message), sha: c.oid, occurredAt, lines,
          merge: MERGE.test(message), themes: commitThemes(message), infra: ARCHITECTURE.filter(([, p]) => p.test(message)).map(([name]) => name),
          ...(creditsAiCoauthor(message) && { aiCoauthor: true }) });
        activity(id, item.repo.id, "commit_authored", occurredAt);
      }
      if (!history.pageInfo?.hasNextPage) continue;
      if (item.page >= pageCap || !history.pageInfo.endCursor) problems.push("page_cap");
      else pending.push({ repo: item.repo, after: history.pageInfo.endCursor, page: item.page + 1 });
    }
  }

  const capped = (connection) => !connection || connection.totalCount > (connection.nodes?.length ?? 0);
  const snapshot = {
    profile: { id: user.id, login: user.login, createdAt: user.createdAt },
    window: { start: window.start, end: window.end },
    repos: [...repos.values()],
    artifacts,
    activities: activities.sort((a, b) => a.occurredAt.localeCompare(b.occurredAt) || a.artifactId.localeCompare(b.artifactId)),
    boundaryCommits,
    restricted: cc.hasAnyRestrictedContributions === true,
    calendar: null,
    coverage: [
      state("profile"),
      state("discovery", errors.includes("commits") ? "graphql_errors" : cc.commitContributionsByRepository.length >= 100 ? "grouped_repo_cap" : null),
      state("owned_repos", !owned || errors.includes("repos") ? "unavailable"
        : owned.totalCount > owned.nodes.length && !(owned.nodes.at(-1)?.createdAt < window.start) ? "page_cap" : null),
      state("projects", problems.length ? [...new Set(problems)].join(",") : null),
      state("collaboration", ["pullRequests", "reviews", "issues"].some((name) => errors.includes(name)) ? "unavailable"
        : [cc.pullRequestContributions, cc.pullRequestReviewContributions, cc.issueContributions].some(capped) ? "page_cap" : null),
    ],
  };
  snapshot.archetypeEvidence = { merges: await merges, changes: changesFrom(snapshot), unreleasedRepos: unreleasedRepos(snapshot, releases, thresholds.gravekeeper) };
  return snapshot;
}
