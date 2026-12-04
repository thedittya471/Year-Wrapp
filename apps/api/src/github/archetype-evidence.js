import { GithubError } from "./client.js";
import { listProjectReleases } from "./project-extras.js";
import { ARCHETYPE_THRESHOLDS, gravekeeperCandidates } from "../wrap/archetypes.js";

const MERGES_QUERY = `query WrapMerges($merged: String!, $authored: String!, $after: String) {
  authored: search(query: $authored, type: ISSUE, first: 1) { issueCount }
  merges: search(query: $merged, type: ISSUE, first: 100, after: $after) {
    issueCount pageInfo { hasNextPage endCursor }
    nodes { ... on PullRequest { id mergedAt author { __typename login } mergedBy { __typename login } repository { isPrivate } } }
  }
}`;
// shortcut: paths and text patches identify measurable files, use Linguist with repository attributes if custom rules become necessary.
const LANGUAGES = new Map(Object.entries({
  c: "C", h: "C", cpp: "C++", cc: "C++", cxx: "C++", hpp: "C++", cs: "C#", clj: "Clojure", cljs: "Clojure",
  css: "CSS", dart: "Dart", ex: "Elixir", exs: "Elixir", erl: "Erlang", fs: "F#", go: "Go", hs: "Haskell", html: "HTML",
  java: "Java", js: "JavaScript", jsx: "JavaScript", mjs: "JavaScript", cjs: "JavaScript", jl: "Julia", kt: "Kotlin", kts: "Kotlin",
  lua: "Lua", m: "Objective-C", mm: "Objective-C++", ml: "OCaml", php: "PHP", pl: "Perl", ps1: "PowerShell", py: "Python", r: "R",
  rb: "Ruby", rs: "Rust", scala: "Scala", sh: "Shell", bash: "Shell", zsh: "Shell", sql: "SQL", swift: "Swift", ts: "TypeScript",
  tsx: "TypeScript", mts: "TypeScript", cts: "TypeScript", vue: "Vue", zig: "Zig",
}));
const IGNORE_PATH = /(?:^|\/)(?:vendor|vendors|third_party|node_modules|dist|build|generated|coverage|\.next)(?:\/|$)|(?:^|\/)(?:package-lock\.json|npm-shrinkwrap\.json|go\.sum|[^/]+\.lock(?:\.[^/]+)?|pnpm-lock\.yaml|bun\.lockb)$|(?:\.min\.(?:js|css)|\.map|\.generated\.[^/]+|\.pb\.go|_pb2\.py)$/i;
const ARCHITECTURE = [
  ["containers", /(?:^|\/)(?:dockerfile(?:\.[^/]+)?|(?:docker-)?compose(?:\.[^/]+)?\.ya?ml)$/i],
  ["kubernetes", /(?:^|\/)(?:k8s|kubernetes)\//i],
  ["ci", /^\.github\/workflows\/|(?:^|\/)(?:\.gitlab-ci\.ya?ml|Jenkinsfile)$|^\.circleci\//i],
  ["iac", /(?:^|\/)terraform\/|\.tf(?:\.json)?$/i],
  ["database", /(?:^|\/)migrations\/|(?:^|\/)schema\.prisma$/i],
  ["proxy", /(?:^|\/)(?:nginx\.conf|Caddyfile)$/i],
  ["monorepo", /(?:^|\/)(?:turbo\.json|pnpm-workspace\.ya?ml|nx\.json)$/i],
  ["deployment", /(?:^|\/)(?:vercel\.json|render\.ya?ml|fly\.toml|netlify\.toml|Procfile)$/i],
  ["architecture-docs", /^docs\/(?:architecture|adr)\//i],
];

async function verifiedMerges(session, snapshot, maxPages, maxExternalRepos) {
  const { login } = snapshot.profile;
  const { start, end } = snapshot.window;
  const range = `${start}..${new Date(Date.parse(end) - 1000).toISOString()}`;
  const merged = `is:pr is:public is:merged merged:${range}`;
  const authored = `is:pr is:public created:${range} author:${login}`;
  const active = new Set(snapshot.activities.map(({ repoId }) => repoId));
  const external = snapshot.repos.filter(({ id, ownerId, visibility }) => active.has(id) && ownerId !== snapshot.profile.id && visibility === "public");
  const scopes = [`user:${login}`, ...external.slice(0, maxExternalRepos).map(({ fullName }) => `repo:${fullName}`)];
  const confirmed = new Map();
  const reviews = snapshot.coverage.some(({ source, state }) => source === "collaboration" && state === "complete")
    ? snapshot.activities.filter(({ kind }) => kind === "review_submitted").length : undefined;
  for (const pr of snapshot.artifacts) {
    if (pr.kind === "pr" && pr.mergedBy === snapshot.profile.id && pr.mergedAt >= start && pr.mergedAt < end) confirmed.set(pr.id, false);
  }
  let authoredCount;
  let completeScopes = 0;
  let failed = false;
  for (const scope of scopes) {
    if (failed) break;
    let after = null;
    for (let page = 0; page < maxPages; page++) {
      let response;
      try {
        response = await session.graphql(MERGES_QUERY, { merged: `${merged} ${scope}`, authored, after });
      } catch (error) {
        if (!(error instanceof GithubError)) throw error;
        failed = true;
        break;
      }
      const { data, errors } = response;
      const results = data.merges;
      if (errors.length || !Array.isArray(results?.nodes) || !results.pageInfo || !Number.isSafeInteger(data.authored?.issueCount)) break;
      authoredCount = data.authored.issueCount;
      for (const pr of results.nodes) {
        if (pr?.repository?.isPrivate !== false || pr.mergedBy?.__typename !== "User" ||
            pr.mergedBy.login?.toLowerCase() !== login.toLowerCase() || !pr.id || !pr.mergedAt) continue;
        const at = Date.parse(pr.mergedAt);
        if (!(at >= Date.parse(start) && at < Date.parse(end)) || pr.author?.__typename === "Bot") continue;
        confirmed.set(pr.id, pr.author?.__typename === "User" && typeof pr.author.login === "string" && pr.author.login.toLowerCase() !== login.toLowerCase());
      }
      if (!results.pageInfo.hasNextPage) { if (results.issueCount <= 1000) completeScopes++; break; }
      if (!results.pageInfo.endCursor || results.pageInfo.endCursor === after) break;
      after = results.pageInfo.endCursor;
    }
  }
  if (authoredCount === undefined) return null;
  return { total: confirmed.size, others: [...confirmed.values()].filter(Boolean).length, authored: authoredCount, reviews,
    complete: completeScopes === scopes.length && external.length <= maxExternalRepos };
}

async function changedFiles(session, commit, repo) {
  const path = `/repos/${repo.fullName.split("/").map(encodeURIComponent).join("/")}/commits/${encodeURIComponent(commit.sha)}`;
  let valid = true;
  const result = await session.restPaged(path, { per_page: 100 }, { pick: (page) => {
    if (page?.sha === commit.sha && Array.isArray(page.files)) return page.files;
    valid = false;
    return [];
  } });
  if (!valid || !result.complete || result.items.length >= 3000) return null;
  return result.items;
}

async function changesFor(session, snapshot, maxCommits, concurrency, thresholds) {
  if (!["projects", "discovery", "owned_repos"].every((source) => snapshot.coverage.some((entry) => entry.source === source && entry.state === "complete"))) return null;
  const commits = snapshot.activities.filter(({ kind }) => kind === "commit_authored");
  // shortcut: inspect complete histories within the request cap, use bulk diff data to cover larger histories.
  const minVolume = Math.min(thresholds.pony.commits, thresholds.architect.commits, thresholds.assassin.commits);
  if (!commits.length || commits.length > maxCommits || (commits.length < minVolume && new Set(commits.map(({ repoId }) => repoId)).size < thresholds.hopper.repos)) return null;
  const artifacts = new Map(snapshot.artifacts.map((item) => [item.id, item]));
  const repos = new Map(snapshot.repos.map((repo) => [repo.id, repo]));
  const languages = new Map();
  const categories = new Set();
  const activeMonths = new Set();
  const changedRepos = new Set();
  const commitSizes = [];
  let architectureCommits = 0;
  for (let index = 0; index < commits.length; index += concurrency) {
    const batch = await Promise.all(commits.slice(index, index + concurrency).map(async (item) => {
      const commit = artifacts.get(item.artifactId);
      const repo = repos.get(item.repoId);
      if (!commit || commit.merge === undefined || !repo || repo.visibility !== "public" || !commit.sha) return null;
      const files = await changedFiles(session, commit, repo);
      return files && { item, commit, files };
    }));
    if (batch.some((commit) => !commit)) return null;
    for (const { item, commit, files } of batch) {
      let size = 0;
      let architecture = false;
      for (const { filename, additions, deletions, patch } of files) {
        if (typeof filename !== "string" || !Number.isSafeInteger(additions) || !Number.isSafeInteger(deletions) || additions < 0 || deletions < 0) return null;
        if (IGNORE_PATH.test(filename) || typeof patch !== "string") continue;
        const count = additions + deletions;
        if (!count) continue;
        size += count;
        const language = LANGUAGES.get(filename.split(".").at(-1).toLowerCase());
        if (language) {
          languages.set(language, (languages.get(language) ?? 0) + count);
          changedRepos.add(item.repoId);
        }
        for (const [category, pattern] of ARCHITECTURE) {
          if (!pattern.test(filename)) continue;
          categories.add(category);
          architecture = true;
        }
      }
      if (architecture) architectureCommits++;
      if (!commit.merge && size > 0) {
        commitSizes.push(size);
        activeMonths.add(item.occurredAt.slice(0, 7));
      }
    }
  }
  commitSizes.sort((a, b) => a - b);
  const mid = Math.floor(commitSizes.length / 2);
  const median = commitSizes.length % 2 ? commitSizes[mid] : ((commitSizes[mid - 1] ?? 0) + (commitSizes[mid] ?? 0)) / 2;
  return { languages, repoCount: changedRepos.size, architectureCommits, categories: categories.size,
    commitSizes, totalLines: commitSizes.reduce((sum, size) => sum + size, 0), activeMonths: activeMonths.size, median };
}

async function unreleasedProjects(session, snapshot, thresholds) {
  const candidates = gravekeeperCandidates(snapshot, thresholds);
  const unreleased = new Set();
  if (!candidates) return unreleased;
  const cutoff = Date.parse(snapshot.window.end);
  const shipped = new Set(snapshot.activities.filter(({ kind }) => kind === "release_published").map(({ repoId }) => repoId));
  for (const repo of candidates.inactive) {
    if (shipped.has(repo.id)) continue;
    let page;
    try {
      page = await listProjectReleases(session, repo);
    } catch (error) {
      if (!(error instanceof GithubError)) throw error;
      if (["budget", "auth", "rate_limited"].includes(error.kind)) break;
      continue;
    }
    if (page.complete && page.items.every((release) => {
      return release?.draft === true || (release?.draft === false && Date.parse(release.published_at) >= cutoff);
    })) unreleased.add(repo.id);
  }
  return unreleased;
}

export async function collectArchetypeEvidence(session, snapshot,
  { maxCommitDetails = 150, mergePages = 5, mergeExternalRepos = 5, concurrency = 6 } = {}, thresholds = ARCHETYPE_THRESHOLDS) {
  const optional = (work) => work.catch((error) => { if (!(error instanceof GithubError)) throw error; return null; });
  const [merges, changes, unreleasedRepos] = await Promise.all([
    verifiedMerges(session, snapshot, mergePages, mergeExternalRepos),
    optional(changesFor(session, snapshot, maxCommitDetails, concurrency, thresholds)),
    unreleasedProjects(session, snapshot, thresholds.gravekeeper),
  ]);
  return { merges, changes, unreleasedRepos };
}
