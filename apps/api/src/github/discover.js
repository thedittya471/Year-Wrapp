import { GithubError } from "./client.js";

// Resolve the profile and find candidate public repos. Contributions only say WHERE to look:
// nothing here produces dated artifacts.

const CAP = 100; // grouped repositories requested per contribution type
const REPO = "id nameWithOwner url isFork isPrivate visibility createdAt primaryLanguage { name } owner { id } defaultBranchRef { name } licenseInfo { spdxId }";
const BY_REPO = (field) => `${field}(maxRepositories: ${CAP}) { repository { ${REPO} } }`;

export const PROFILE_QUERY = `query($login: String!, $from: DateTime!, $to: DateTime!) {
  repositoryOwner(login: $login) {
    __typename id login url
    ... on User {
      createdAt
      contributionsCollection(from: $from, to: $to) {
        hasAnyRestrictedContributions
        restrictedContributionsCount
        contributionCalendar { totalContributions }
        ${BY_REPO("commitContributionsByRepository")}
        ${BY_REPO("pullRequestContributionsByRepository")}
        ${BY_REPO("issueContributionsByRepository")}
        ${BY_REPO("pullRequestReviewContributionsByRepository")}
      }
    }
  }
}`;

const GROUPS = {
  commitContributionsByRepository: "commits",
  pullRequestContributionsByRepository: "pullRequests",
  issueContributionsByRepository: "issues",
  pullRequestReviewContributionsByRepository: "reviews",
};

export class ProfileError extends Error {
  constructor(code) {
    super(code);
    this.code = code; // USER_NOT_FOUND | ORGANIZATION_HANDLE
  }
}

const license = (spdx) => (spdx && spdx !== "NOASSERTION" && spdx !== "OTHER" ? spdx : null);

function fromGraphql(r, checkedAt) {
  if (r.isPrivate !== false || (r.visibility && r.visibility !== "PUBLIC")) return null; // only explicitly public repos
  return { id: r.id, ownerId: r.owner.id, fullName: r.nameWithOwner, url: r.url, visibility: "public", fork: r.isFork,
    defaultBranch: r.defaultBranchRef?.name ?? null, license: license(r.licenseInfo?.spdxId), licenseCheckedAt: checkedAt, createdAt: r.createdAt, language: r.primaryLanguage?.name ?? null };
}

function repoFromRest(r, checkedAt) {
  if (r.private !== false || (r.visibility && r.visibility !== "public")) return null;
  return { id: r.node_id, ownerId: r.owner.node_id, fullName: r.full_name, url: r.html_url, visibility: "public", fork: r.fork,
    defaultBranch: r.default_branch ?? null, license: license(r.license?.spdx_id), licenseCheckedAt: checkedAt, createdAt: r.created_at,
    pushedAt: r.pushed_at, updatedAt: r.updated_at, archived: r.archived, language: r.language ?? null };
}

/** session = github client lookup(). Returns { profile, restricted, repos, candidates, ownedRepoIds, coverage }. */
export async function discover(session, { username, window, now = () => new Date() }) {
  const checkedAt = now().toISOString();
  const { data, errors } = await session.graphql(PROFILE_QUERY, { login: username, from: window.start, to: window.empty ? window.end : new Date(Date.parse(window.end) - 1000).toISOString() });
  const owner = data.repositoryOwner;
  if (!owner) {
    if (errors.some((error) => error.type !== "NOT_FOUND")) throw new GithubError("bad_response");
    throw new ProfileError("USER_NOT_FOUND");
  }
  if (owner.__typename !== "User") throw new ProfileError("ORGANIZATION_HANDLE");

  const profile = { id: owner.id, login: owner.login, createdAt: owner.createdAt, url: owner.url };
  const repos = new Map();
  const add = (repo) => repo && !repos.has(repo.id) && repos.set(repo.id, repo);

  // Discovery source
  const cc = owner.contributionsCollection;
  const candidates = { commits: [], pullRequests: [], issues: [], reviews: [] };
  const reasons = errors.length ? ["graphql_errors"] : [];
  if (!cc) {
    reasons.push(errors.length ? "graphql_errors" : "no_contribution_data");
  } else {
    for (const [field, key] of Object.entries(GROUPS)) {
      const groups = cc[field];
      if (!Array.isArray(groups)) {
        reasons.push("graphql_errors");
        continue;
      }
      if (groups.length >= CAP) reasons.push("grouped_repo_cap");
      for (const g of groups) {
        const repo = fromGraphql(g.repository, checkedAt);
        if (!repo) continue;
        add(repo);
        if (!candidates[key].includes(repo.id)) candidates[key].push(repo.id);
      }
    }
  }
  const coverage = [{ source: "profile", state: "complete" }];
  coverage.push(window.empty ? { source: "discovery", state: "complete" }
    : { source: "discovery", ...(reasons.length ? { state: "incomplete", reason: [...new Set(reasons)].join(",") } : { state: "complete" }) });

  // Owned public repos: project origins and older-project context
  const ownedRepoIds = [];
  try {
    const out = await session.restPaged(`/users/${encodeURIComponent(profile.login)}/repos`, { type: "owner", sort: "created", per_page: 100 });
    for (const raw of out.items) {
      const repo = repoFromRest(raw, checkedAt);
      if (!repo || repo.ownerId !== profile.id) continue;
      repos.set(repo.id, { ...repo, ...repos.get(repo.id), pushedAt: repo.pushedAt });
      ownedRepoIds.push(repo.id);
    }
    coverage.push(out.complete ? { source: "owned_repos", state: "complete" } : { source: "owned_repos", state: "incomplete", reason: out.reason });
  } catch (err) {
    if (!(err instanceof GithubError)) throw err;
    if (["auth", "rate_limited"].includes(err.kind)) throw err; // shared failure: do not pretend, surface it
    coverage.push({ source: "owned_repos", state: "unknown", reason: err.reason ?? err.kind });
  }

  const count = cc?.contributionCalendar?.totalContributions;
  const restricted = cc?.restrictedContributionsCount;
  const calendar = Number.isSafeInteger(count) && !window.empty
    ? { contributions: count, ...(Number.isSafeInteger(restricted) && restricted > 0 && { restrictedContributions: restricted }) }
    : null;
  return { profile, calendar, restricted: cc?.hasAnyRestrictedContributions === true, repos: [...repos.values()], candidates, ownedRepoIds: [...new Set(ownedRepoIds)], coverage };
}
