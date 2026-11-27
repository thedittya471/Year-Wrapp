import { OSI_APPROVED } from "./approved-licenses.js";
import { GithubError } from "./client.js";

const MAX_PRS = 30; // PR detail fetches per lookup
const MAX_REVIEW_PRS = 10; // PRs whose reviews are inspected

const inWindow = (w, iso) => iso >= w.start && iso < w.end;
const iso = (s) => new Date(s).toISOString();
const isPublic = (repo) => repo?.private === false && (!repo.visibility || repo.visibility === "public");
const searchRepoName = (item) => new URL(item.repository_url).pathname.split("/").slice(2).join("/");

/** External = base repo owned by someone else. openSource needs a public repo AND an approved SPDX ID. */
export function classifyRepo(repo, profile) {
  const external = repo.ownerId !== profile.id;
  return { external, openSource: external && repo.visibility === "public" && OSI_APPROVED.has(repo.license) };
}

const repoRecord = (r, checkedAt) => ({
  id: r.node_id, ownerId: r.owner.node_id, fullName: r.full_name, url: r.html_url, visibility: "public", fork: r.fork,
  defaultBranch: r.default_branch ?? null, license: r.license?.spdx_id && !["NOASSERTION", "OTHER"].includes(r.license.spdx_id) ? r.license.spdx_id : null,
  licenseCheckedAt: checkedAt, createdAt: r.created_at, language: r.language ?? null,
});

/**
 * Authored PRs (opened and merged found separately), issues, and submitted reviews.
 * Returns { artifacts, activities, repos, coverage }. A PR artifact can carry two differently dated activities;
 * its activity subject is always the author, never the merger.
 */
export async function collectCollaboration(session, { profile, window, repos = [], now = () => new Date(), maxPrs = MAX_PRS, maxReviewPrs = MAX_REVIEW_PRS, authorizedRepo }) {
  const checkedAt = now().toISOString();
  const artifacts = new Map();
  const activities = new Map(); // key: artifact + kind
  const repoMap = new Map(repos.map((r) => [r.id, r]));
  const byName = new Map(repos.map((r) => [r.fullName.toLowerCase(), r]));
  const problems = [];
  const inScope = (repo) => authorizedRepo
    ? repo?.node_id === authorizedRepo.id
    : isPublic(repo);
  const note = (reason, what) => problems.push({ reason, what });
  const addActivity = (artifactId, repoId, kind, occurredAt) => {
    if (inWindow(window, occurredAt)) activities.set(`${artifactId}|${kind}`, { artifactId, repoId, kind, occurredAt, subjectId: profile.id });
  };
  const addRepo = (r) => { repoMap.set(r.id, repoMap.get(r.id) ?? r); byName.set(r.fullName.toLowerCase(), repoMap.get(r.id)); return repoMap.get(r.id); };

  // Run a step; classify upstream failures as coverage problems, but let shared failures surface.
  async function step(what, fn) {
    try {
      return await fn();
    } catch (err) {
      if (!(err instanceof GithubError) || ["auth", "rate_limited"].includes(err.kind)) throw err;
      note(err.reason, what);
    }
  }

  const range = `${window.start}..${new Date(Date.parse(window.end) - 1000).toISOString().replace(".000Z", "Z")}`;
  async function search(what, q) {
    let incomplete = false;
    const out = await session.restPaged("/search/issues", { q: `${q} ${authorizedRepo ? `repo:${authorizedRepo.fullName}` : "is:public"}`, per_page: 100 }, {
      pick: (b) => { if (b.incomplete_results) incomplete = true; return b.items ?? []; } });
    if (!out.complete) note(out.reason, what);
    if (incomplete) note("search_incomplete", what);
    return out.items;
  }

  async function repoFor(item) {
    const name = searchRepoName(item);
    if (authorizedRepo) return name.toLowerCase() === authorizedRepo.fullName.toLowerCase() ? authorizedRepo : null;
    const known = byName.get(name.toLowerCase());
    if (known) return known;
    const raw = await session.rest(`/repos/${name.split("/").map(encodeURIComponent).join("/")}`);
    return isPublic(raw) ? addRepo(repoRecord(raw, checkedAt)) : null;
  }

  if (!window.empty) {
    // PRs: opened and merged are separate searches, merged by artifact ID.
    const hits = new Map();
    for (const [what, q] of [["prs_opened", `author:${profile.login} is:pr created:${range}`], ["prs_merged", `author:${profile.login} is:pr is:merged merged:${range}`]]) {
      for (const item of (await step(what, () => search(what, q))) ?? []) if (item.pull_request?.url) hits.set(item.node_id, item);
    }
    const list = [...hits.values()];
    if (list.length > maxPrs) note("pr_cap", "prs");
    for (const item of list.slice(0, maxPrs)) {
      await step("pr_detail", async () => {
        // Search already carries the dates on most hits. Reuse them when discovery verified the base repo.
        const known = item.repository_url && byName.get(searchRepoName(item).toLowerCase());
        let pr = item;
        let base = known;
        if (known?.visibility === "public" && !authorizedRepo && item.created_at && Object.hasOwn(item.pull_request, "merged_at") && typeof item.draft === "boolean") {
          if (item.user?.node_id !== profile.id) return;
          pr = { ...item, merged_at: item.pull_request.merged_at };
        } else {
          try {
            pr = await session.rest(new URL(item.pull_request.url).pathname);
          } catch (err) {
            if (err instanceof GithubError && ["not_found", "forbidden"].includes(err.kind)) return note("inaccessible_details", "pr_detail");
            throw err;
          }
          if (pr.user?.node_id !== profile.id || !inScope(pr.base?.repo)) return;
          base = authorizedRepo ?? addRepo(repoRecord(pr.base.repo, checkedAt));
        }
        const id = pr.node_id;
        artifacts.set(id, { id, kind: "pr", repoId: base.id, actorId: profile.id, url: pr.html_url, title: pr.title,
          openedAt: iso(pr.created_at), mergedAt: pr.merged_at ? iso(pr.merged_at) : null, closedAt: pr.closed_at ? iso(pr.closed_at) : null,
          draft: pr.draft === true, state: pr.merged_at ? "merged" : pr.state, mergedBy: pr.merged_by?.node_id ?? null });
        addActivity(id, base.id, "pr_opened", iso(pr.created_at));
        if (pr.merged_at) addActivity(id, base.id, "pr_merged", iso(pr.merged_at));
      });
    }

    // Issues
    for (const item of (await step("issues", () => search("issues", `author:${profile.login} is:issue created:${range}`))) ?? []) {
      if (item.pull_request || item.user?.node_id !== profile.id) continue;
      await step("issue_repo", async () => {
        const repo = await repoFor(item);
        if (!repo) return;
        artifacts.set(item.node_id, { id: item.node_id, kind: "issue", repoId: repo.id, actorId: profile.id, url: item.html_url, title: item.title });
        addActivity(item.node_id, repo.id, "issue_opened", iso(item.created_at));
      });
    }

    // Reviews on other people's PRs, dated by their own submission time
    const reviewed = ((await step("reviews", () => search("reviews", `reviewed-by:${profile.login} -author:${profile.login} is:pr updated:>=${window.start.slice(0, 10)}`))) ?? [])
      .filter((i) => i.user?.node_id !== profile.id);
    if (reviewed.length > maxReviewPrs) note("review_pr_cap", "reviews");
    for (const item of reviewed.slice(0, maxReviewPrs)) {
      await step("review_detail", async () => {
        const repo = await repoFor(item);
        if (!repo) return;
        const out = await session.restPaged(`${new URL(item.pull_request.url).pathname}/reviews`, { per_page: 100 });
        if (!out.complete) note(out.reason, "review_detail");
        for (const rv of out.items) {
          if (rv.user?.node_id !== profile.id || rv.state === "PENDING" || !rv.submitted_at) continue;
          const at = iso(rv.submitted_at);
          if (!inWindow(window, at)) continue;
          artifacts.set(rv.node_id, { id: rv.node_id, kind: "review", repoId: repo.id, actorId: profile.id, url: rv.html_url, title: `Review on ${item.title}`, prId: item.node_id });
          addActivity(rv.node_id, repo.id, "review_submitted", at);
        }
      });
    }
  }

  const sorted = [...activities.values()].sort((a, b) => a.occurredAt.localeCompare(b.occurredAt) || a.artifactId.localeCompare(b.artifactId) || a.kind.localeCompare(b.kind));
  const coverage = [{ source: "collaboration", scope: authorizedRepo ? "authorized PRs, issues, and reviews" : "public PRs, issues, and reviews",
    ...(problems.length ? { state: "incomplete", reason: [...new Set(problems.map((p) => p.reason))].join(",") } : { state: "complete" }) }];
  return { artifacts: [...artifacts.values()], activities: sorted, repos: [...repoMap.values()], coverage };
}
