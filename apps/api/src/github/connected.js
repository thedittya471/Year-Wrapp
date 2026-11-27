import { collectCollaboration } from "./collaboration.js";
import { GithubError } from "./client.js";
import { collectProjects } from "./projects.js";

export async function collectConnected(session, { profile, window, maxRepos = 12 }) {
  const repos = new Map();
  const reasons = new Set();
  const installations = await session.restPaged("/user/installations", { per_page: 100 }, { pick: (body) => body.installations });
  if (!installations.complete) reasons.add(installations.reason);

  for (const { id, suspended_at } of installations.items) {
    if (suspended_at || !Number.isSafeInteger(id)) continue;
    try {
      const out = await session.restPaged(`/user/installations/${id}/repositories`, { per_page: 100 }, { pick: (body) => body.repositories });
      if (!out.complete) reasons.add(out.reason);
      for (const r of out.items) {
        if (!r.node_id || !r.owner?.node_id || !/^[\w.-]+\/[\w.-]+$/.test(r.full_name)) continue;
        repos.set(r.node_id, {
          id: r.node_id, ownerId: r.owner.node_id, fullName: r.full_name, url: r.html_url,
          visibility: r.visibility === "public" ? "public" : "private", fork: r.fork,
          defaultBranch: r.default_branch, createdAt: r.created_at, pushedAt: r.pushed_at,
          license: r.license?.spdx_id ?? null, language: r.language ?? null,
        });
      }
    } catch (error) {
      if (!(error instanceof GithubError) || ["auth", "rate_limited"].includes(error.kind)) throw error;
      reasons.add(error.reason);
      if (error.kind === "budget") break;
    }
  }
  // The public collector already covers public discoveries. Use authorization for private repositories.
  const authorized = [...repos.values()].filter((r) => r.visibility === "private");
  const selected = authorized.slice(0, maxRepos);
  if (authorized.length > selected.length) reasons.add("repo_cap");
  const projects = await collectProjects(session, {
    profile, window, repos: selected, maxRepos, candidates: { commits: selected.map((r) => r.id) },
    ownedRepoIds: selected.filter((r) => r.ownerId === profile.id).map((r) => r.id),
  });
  const collaboration = { artifacts: [], activities: [], repos: selected, coverage: [] };
  for (const repo of selected) {
    if (window.empty) break;
    const result = await collectCollaboration(session, { profile, window, repos: [repo], authorizedRepo: repo, maxPrs: 10, maxReviewPrs: 5 });
    collaboration.artifacts.push(...result.artifacts);
    collaboration.activities.push(...result.activities);
    collaboration.coverage.push(...result.coverage);
    if (result.coverage.some(({ reason }) => /deadline|request_cap/.test(reason ?? ""))) break;
  }
  const coverage = [...projects.coverage, ...collaboration.coverage];
  for (const item of coverage) if (item.state !== "complete") reasons.add(item.reason);
  return {
    repos: selected, projects, collaboration, authorizedCount: authorized.length,
    coverage: { source: "authorized_repos", state: reasons.size ? "incomplete" : "complete", ...(reasons.size && { reason: [...reasons].join(",") }) },
  };
}
