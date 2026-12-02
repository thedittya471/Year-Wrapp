import { GithubError } from "./client.js";

const MAX_ORIGINS = 5; // most recent older owned repos kept as flashbacks / quiet-year context

const inWindow = (w, iso) => iso >= w.start && iso < w.end;
const title = (message) => message.split("\n")[0].slice(0, 80);
const AI_COAUTHOR_NAMES = new Set(["ai", "claude code", "copilot", "copilot[bot]", "github copilot", "codex", "codex[bot]", "cursor agent", "cursoragent", "gemini code assist"]);
const AI_COAUTHOR_EMAILS = new Set(["noreply@anthropic.com", "copilot@github.com", "cursoragent@cursor.com"]);

function creditsAiCoauthor(message) {
  const footer = message.trimEnd().split(/\r?\n[ \t]*\r?\n/).at(-1);
  return footer.split(/\r?\n/).some((line) => {
    const match = /^co-authored-by:[ \t]*(.+?)(?:[ \t]+<?([^<>\s]+@[^<>\s]+)>?)?$/i.exec(line.trimEnd());
    return match && (AI_COAUTHOR_NAMES.has(match[1].toLowerCase()) || AI_COAUTHOR_EMAILS.has(match[2]?.toLowerCase()));
  });
}

/**
 * Attributable project work. Inputs come from discover(): { profile, repos, candidates, ownedRepoIds }.
 * Returns { artifacts, activities, origins, coverage }. Commits are default-branch, author-filtered,
 * and window-filtered locally by author date. Unlinked or mismatched authors are omitted.
 */
export async function collectProjects(session, { profile, repos, candidates, ownedRepoIds, window, maxRepos = 20, connected = false, fullScan = false }) {
  const byId = new Map(repos.map((r) => [r.id, r]));
  const artifacts = new Map();
  const activities = [];
  const origins = [];
  const problems = [];

  // Owned repo creation is its own action. A fork's creation says nothing about authorship.
  const owned = ownedRepoIds.map((id) => byId.get(id)).filter((r) => r && !r.fork);
  for (const r of owned) {
    if (inWindow(window, r.createdAt)) {
      artifacts.set(r.id, { id: r.id, kind: "repo", repoId: r.id, actorId: profile.id, url: r.url, title: r.fullName.split("/")[1] });
      activities.push({ artifactId: r.id, repoId: r.id, kind: "repo_created", occurredAt: r.createdAt, subjectId: profile.id });
    }
  }
  const older = owned.filter((r) => r.createdAt < window.start).sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, MAX_ORIGINS);
  for (const r of older) {
    origins.push({ artifactId: r.id, repoId: r.id, kind: "repo_created", occurredAt: r.createdAt,
      artifact: { id: r.id, kind: "repo", repoId: r.id, actorId: profile.id, url: r.url, title: r.fullName.split("/")[1] } });
  }

  // Commits
  const recentlyPushed = owned
    .filter((repo) => repo.defaultBranch && repo.pushedAt >= window.start)
    .sort((a, b) => b.pushedAt.localeCompare(a.pushedAt));
  const targets = [...new Set([...candidates.commits, ...recentlyPushed.map((repo) => repo.id)])]
    .map((id) => byId.get(id)).filter(Boolean);
  const inspect = window.empty ? [] : targets.slice(0, maxRepos);
  if (targets.length > inspect.length && !window.empty) problems.push({ reason: "repo_cap", repoIds: targets.slice(maxRepos).map((r) => r.id) });

  for (const repo of inspect) {
    const [ownerName, name] = repo.fullName.split("/");
    const params = { author: profile.login, since: window.start, until: window.end, per_page: 100 };
    if (repo.defaultBranch) params.sha = repo.defaultBranch;
    let out;
    try {
      out = await session.restPaged(`/repos/${encodeURIComponent(ownerName)}/${encodeURIComponent(name)}/commits`, params);
    } catch (err) {
      if (!(err instanceof GithubError)) throw err;
      if (err.status === 409) continue; // empty repository: nothing authored
      if (["auth", "rate_limited"].includes(err.kind) || (fullScan && !["forbidden", "not_found"].includes(err.kind))) throw err;
      problems.push({ reason: err.reason, repoIds: [repo.id] });
      if (err.kind === "budget") { problems.push({ reason: err.reason, repoIds: inspect.slice(inspect.indexOf(repo) + 1).map((r) => r.id) }); break; }
      continue;
    }
    if (connected && out.reason === "auth") throw new GithubError("auth");
    if (!out.complete) problems.push({ reason: out.reason, repoIds: [repo.id] });
    for (const c of out.items) {
      const at = c.commit?.author?.date;
      if (!c.sha || !at || c.author?.node_id !== profile.id) continue; // ambiguous attribution
      const when = new Date(at).toISOString();
      if (!inWindow(window, when)) continue;
      const id = `${repo.id}:${c.sha}`;
      if (artifacts.has(id)) continue; // duplicate SHA
      const message = c.commit.message ?? "";
      artifacts.set(id, { id, kind: "commit", repoId: repo.id, actorId: profile.id, url: `${repo.url}/commit/${c.sha}`,
        title: title(message), ...(creditsAiCoauthor(message) && { aiCoauthor: true }) });
      activities.push({ artifactId: id, repoId: repo.id, kind: "commit_authored", occurredAt: when, subjectId: profile.id });
    }
  }

  activities.sort((a, b) => a.occurredAt.localeCompare(b.occurredAt) || a.artifactId.localeCompare(b.artifactId));
  const coverage = [problems.length
    ? { source: "projects", scope: "default-branch commits", state: "incomplete", reason: [...new Set(problems.map((p) => p.reason))].join(","), repoIds: [...new Set(problems.flatMap((p) => p.repoIds))] }
    : { source: "projects", scope: "default-branch commits", state: "complete" }];
  return { artifacts: [...artifacts.values()], activities, origins, coverage };
}
