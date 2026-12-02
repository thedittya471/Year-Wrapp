import { GithubError } from "../github/client.js";
import { ProfileError, repoFromRest } from "../github/discover.js";
import { collectPublicSnapshot, collectSnapshot, serializeWrap } from "./service.js";
import { beforeAccount } from "./window.js";

async function authorizedRepos(session) {
  const result = await session.restPaged("/user/repos", {
    affiliation: "owner,collaborator,organization_member", visibility: "all", sort: "pushed", per_page: 100,
  });
  if (result.reason === "auth") throw new GithubError("auth");
  return result;
}

async function authorizedOrganizations(session) {
  try {
    const result = await session.restPaged("/user/orgs", { per_page: 100 });
    if (result.reason === "auth") throw new GithubError("auth");
    return [...new Set(result.items.map(({ login }) => login))].sort((a, b) => a.localeCompare(b));
  } catch (error) {
    if (!(error instanceof GithubError) || !["forbidden", "not_found"].includes(error.kind)) throw error;
    return [];
  }
}

async function collectPrivateSnapshot(session, { profile, year, window, maxRepos, repos, complete }) {
  const state = complete ? "complete" : "incomplete";
  const discovery = {
    profile, repos,
    candidates: { commits: repos.filter((repo) => repo.defaultBranch && (!repo.pushedAt || repo.pushedAt >= window.start))
      .sort((a, b) => (b.pushedAt ?? "").localeCompare(a.pushedAt ?? "")).map(({ id }) => id) },
    ownedRepoIds: repos.filter(({ ownerId }) => ownerId === profile.id).map(({ id }) => id),
    coverage: [{ source: "profile", state: "complete" }, { source: "discovery", state }, { source: "owned_repos", state }],
  };
  return collectSnapshot(session, { discovery, year, window, maxRepos, connected: true, fullScan: true });
}

export async function collectConnectedWrap({ userSession, publicSession, user, year, window, viewedAt, maxRepos, releasedYears }) {
  if (beforeAccount(window, user.created_at)) return null;
  const profile = { id: user.node_id, login: user.login, createdAt: user.created_at };
  const options = { year, window, maxRepos };
  const [authorized, organizations] = await Promise.all([authorizedRepos(userSession), authorizedOrganizations(userSession)]);
  const checkedAt = new Date().toISOString();
  const repos = authorized.items.filter((repo) => repo.created_at < window.end);
  const publicRepos = repos.map((repo) => repoFromRest(repo, checkedAt)).filter(Boolean);
  const privateRepos = repos.map((repo) => repoFromRest(repo, checkedAt, true)).filter(Boolean);
  const [publicSnapshot, privateSnapshot] = await Promise.all([
    collectPublicSnapshot(publicSession, {
      ...options, username: profile.login, accessiblePublicRepos: publicRepos, reportReleaseCoverage: true, fullScan: true,
    }).catch((error) => {
      if (error instanceof ProfileError || (error instanceof GithubError && error.kind === "auth")) {
        throw new GithubError("unavailable", { reason: "public_source_unavailable" });
      }
      throw error;
    }),
    collectPrivateSnapshot(userSession, { ...options, profile, repos: privateRepos, complete: authorized.complete }),
  ]);

  // Scope the merged views by repository ID and use the authenticated identity for both.
  const privateIds = new Set(privateSnapshot.repos.map(({ id }) => id));
  if (publicSnapshot?.profile.id !== profile.id) throw new GithubError("unavailable");
  const publicData = {
    ...publicSnapshot,
    repos: publicSnapshot.repos.filter(({ id }) => !privateIds.has(id)),
    activities: publicSnapshot.activities.filter(({ repoId }) => !privateIds.has(repoId)),
    artifacts: publicSnapshot.artifacts.filter(({ repoId }) => !privateIds.has(repoId)),
    origins: publicSnapshot.origins.filter(({ repoId }) => !privateIds.has(repoId)),
  };
  const combined = {
    profile, year, window, connected: true, restricted: publicData.restricted,
    starterReadme: publicData.starterReadme,
    repos: [...publicData.repos, ...privateSnapshot.repos],
    activities: [...publicData.activities, ...privateSnapshot.activities],
    artifacts: [...publicData.artifacts, ...privateSnapshot.artifacts],
    origins: [...publicData.origins, ...privateSnapshot.origins],
    coverage: [...publicData.coverage, ...privateSnapshot.coverage],
  };
  return {
    wrap: { ...serializeWrap(combined, window, { viewedAt }), releasedYears, organizations },
    shareWrap: { ...serializeWrap(publicData, window, { viewedAt }), releasedYears },
  };
}
