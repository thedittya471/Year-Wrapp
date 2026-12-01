// Fixture-backed upstream for browser tests. Behavior depends on the handle:
//   ghost*   -> missing user          acme*     -> organization
//   quiet-*  -> brand-new account     partial-* -> commits ok, search fails (partial coverage)
//   roast-*  -> 16 days of October upstream work, then quiet
//   great-*  -> the same October run, with a verified November return
//   dry-*    -> July and August projects, a quiet October
//   flaky-*  -> fails while state.outage is true, otherwise like the default
//   anything else -> builder commits plus a merged docs PR (mixed profile, two share options)
import { readFileSync } from "node:fs";

const sample = (n) => readFileSync(new URL(`../../apps/api/test/fixtures/github/${n}.json`, import.meta.url), "utf8");
const json = (b, init) => new Response(JSON.stringify(b), init);
const status = (s) => new Response("", { status: s });
const demoDates = {
  "sept-builder": "2026-09-28", "sept-upstream": "2026-09-28",
  "october-first-pr": "2026-10-18", "january-empty": "2026-01-24", "december-empty": "2026-12-12",
};
export const demoDateFor = (username) => `${demoDates[username] ?? "2026-11-28"}T12:00:00Z`;

export function createFakeGithub(state = { outage: false }, demoDate = "") {
  let lastLogin = "meera-builds"; // requests such as a PR detail carry no login: assume the one looked up just before
  const loginOf = (u, init) => {
    if (u.pathname === "/graphql") return JSON.parse(init.body).variables.login;
    const m = /^\/users\/([^/]+)\/repos$/.exec(u.pathname);
    if (m) return decodeURIComponent(m[1]);
    const q = u.searchParams.get("q") ?? "";
    return u.searchParams.get("author") ?? /(?:author|reviewed-by):(\S+)/.exec(q)?.[1];
  };
  const personalize = (text, login) => JSON.parse(text.replaceAll("U_meera", `U_${login}`).replaceAll("meera-builds", login));

  async function fetch(url, init = {}) {
    const u = new URL(url);
    const login = loginOf(u, init) ?? lastLogin;
    lastLogin = login;
    const id = `U_${login}`;
    const octoberRun = /^(roast|great)-/.test(login);
    const empty = ["january-empty", "december-empty"].includes(login) ||
      (login === "spider-return" && demoDate.slice(0, 10) < "2026-07-12");
    const upstreamOnly = octoberRun || ["first-pr", "october-first-pr", "closed-pr", "one-upstream", "issue-scout", "review-buddy", "sept-upstream"].includes(login);
    const noPr = /^(quiet|dry)-/.test(login) || empty || ["last-save", "week-by-week", "one-frame", "comeback", "starter-readme", "side-quests", "release-ready", "one-commit", "spider-return", "issue-scout", "review-buddy", "lights-on", "october-builder"].includes(login);
    const ownedRepos = () => {
      const repos = personalize(sample("owned-repos"), login);
      if (login.startsWith("quiet-") || empty || upstreamOnly) return [];
      if (login === "last-save") return repos.slice(1);
      if (login === "spider-return") return repos.slice(0, 1);
      if (login === "side-quests") repos[1] = { ...repos[1], pushed_at: "2026-09-15T10:00:00Z" };
      return repos;
    };
    const plain = state.outage && login.startsWith("flaky-") ? "outage" : null;

    if (u.pathname === "/graphql") {
      if (plain) return status(500);
      if (login.startsWith("ghost")) return json({ data: { repositoryOwner: null } });
      if (login.startsWith("acme")) return json({ data: { repositoryOwner: { __typename: "Organization", id: "O_1", login, url: "u" } } });
      const data = personalize(sample("profile"), login);
      if (["one-commit", "meera-builds"].includes(login)) {
        const [project] = data.repositoryOwner.contributionsCollection.commitContributionsByRepository;
        project.repository.primaryLanguage = { name: "TypeScript" };
      }
      if (login.startsWith("quiet-")) {
        Object.assign(data.repositoryOwner, { createdAt: "2026-11-10T00:00:00Z" });
        Object.assign(data.repositoryOwner.contributionsCollection, { commitContributionsByRepository: [], pullRequestContributionsByRepository: [] });
      }
      if (upstreamOnly) {
        const collection = data.repositoryOwner.contributionsCollection;
        const [upstream] = collection.pullRequestContributionsByRepository;
        collection.commitContributionsByRepository = octoberRun ? [upstream] : [];
        collection.pullRequestContributionsByRepository = [upstream];
      }
      if (empty || login === "last-save") {
        Object.assign(data.repositoryOwner.contributionsCollection, { commitContributionsByRepository: [], pullRequestContributionsByRepository: [] });
      }
      return json({ data });
    }
    if (plain) return status(500);
    if (/^\/users\/[^/]+\/repos$/.test(u.pathname)) return json(ownedRepos());
    if (u.pathname.endsWith("/commits")) {
      if (login.startsWith("quiet-")) return json([]);
      const commit = (sha, date, msg) => ({ sha, author: { node_id: id }, commit: { message: msg, author: { date } } });
      if (octoberRun || login === "october-builder") {
        const commits = Array.from({ length: 16 }, (_, i) => {
          const day = String(i + 4).padStart(2, "0");
          return commit(`oct${day}`, `2026-10-${day}T10:00:00Z`, `Update docs example ${i + 1}`);
        });
        if (login.startsWith("great-")) commits.push(commit("nov07", "2026-11-07T10:00:00Z", "Update installation guide"));
        return json(commits);
      }
      const timeline = {
        "week-by-week": ["07-12", "07-20", "08-03", "08-17"],
        "one-frame": ["07-12", "07-13", "07-14", "07-15", "07-16", "07-17", "07-18", "07-20"],
        comeback: ["07-12", "09-10"],
        "one-commit": ["07-12"],
      }[login];
      if (timeline) return json(timeline.map((date, i) => commit(`demo${i}`, `2026-${date}T10:00:00Z`, `Improve campus map ${i + 1}`)));
      if (login === "side-quests") return json([commit("side1", "2026-09-15T10:00:00Z", "Build the side project")]);
      return json([commit("a1b2c3d", "2026-07-12T10:00:00Z", "Add map"), commit("d4e5f6a", "2026-08-20T10:00:00Z", "Add search")]);
    }
    const pr = { node_id: "PR_1", number: 42, html_url: "https://github.com/example/docs-project/pull/42", title: "Fix typo in install guide", state: "closed", draft: false,
      created_at: "2026-10-04T08:00:00Z", merged_at: "2026-10-11T12:00:00Z", closed_at: "2026-10-11T12:00:00Z", merged_by: { node_id: "U_maint" }, user: { node_id: id },
      base: { repo: { node_id: "R_mdocs", full_name: "example/docs-project", html_url: "https://github.com/example/docs-project", fork: false, private: false, default_branch: "main",
        created_at: "2021-01-01T00:00:00Z", license: { spdx_id: "Apache-2.0" }, owner: { node_id: "U_proj" } } } };
    if (["first-pr", "october-first-pr", "december-closer"].includes(login)) Object.assign(pr, { state: "open", merged_at: null, closed_at: null });
    if (login === "closed-pr") Object.assign(pr, { merged_at: null, closed_at: "2026-10-13T12:00:00Z" });
    if (login === "sept-upstream") Object.assign(pr, { created_at: "2026-08-04T08:00:00Z", merged_at: "2026-08-11T12:00:00Z", closed_at: "2026-08-11T12:00:00Z" });
    if (login === "lights-on") {
      const [repo] = ownedRepos();
      pr.base.repo = repo;
      pr.html_url = `${repo.html_url}/pull/42`;
    }
    const repoApi = `https://api.github.com/repos/${pr.base.repo.full_name}`;
    if (u.pathname.endsWith("/releases")) {
      const [repo] = ownedRepos();
      return json(login === "release-ready" && repo ? [{ node_id: "REL_1", draft: false, tag_name: "v1.0.0",
        published_at: "2026-09-14T12:00:00Z", author: { node_id: id }, html_url: `${repo.html_url}/releases/tag/v1.0.0` }] : []);
    }
    if (u.pathname.endsWith("/readme") && login === "starter-readme") return json({
      encoding: "base64", content: Buffer.from("# React + Vite\n\nThis template provides a minimal setup to get React working in Vite with HMR\n\n@vitejs/plugin-react\n@vitejs/plugin-react-swc").toString("base64"),
      html_url: `https://github.com/${login}/campus-map/blob/d4e5f6a/README.md`,
    });
    if (u.pathname === "/search/issues") {
      if (login.startsWith("partial-")) return status(500);
      const q = u.searchParams.get("q");
      if (q.includes("is:issue")) return json({ items: login === "issue-scout" ? [{
        node_id: "ISSUE_1", title: "Installation guide links to an old package", user: pr.user,
        repository_url: repoApi, created_at: "2026-08-05T10:00:00Z", html_url: "https://github.com/example/docs-project/issues/4",
      }] : [] });
      if (q.includes("reviewed-by:")) return json({ items: ["review-buddy", "lights-on"].includes(login) ? [{
        user: { node_id: "U_other" }, repository_url: repoApi, pull_request: { url: `${repoApi}/pulls/42` },
      }] : [] });
      if (noPr) return json({ items: [] });
      return json({ items: [{ node_id: pr.node_id, title: pr.title, user: pr.user, repository_url: "https://api.github.com/repos/example/docs-project",
        pull_request: { url: "https://api.github.com/repos/example/docs-project/pulls/42" }, created_at: pr.created_at, html_url: pr.html_url }] });
    }
    if (u.pathname.endsWith("/pulls/42/reviews")) return json(
      (login === "lights-on" ? ["07-14", "08-18", "09-22"] : ["08-18"]).map((date, i) => ({
        node_id: `RV_${i}`, user: { node_id: id }, state: "APPROVED", submitted_at: `2026-${date}T10:00:00Z`,
        html_url: `${pr.html_url}#pullrequestreview-${i}`,
      })),
    );
    if (u.pathname === "/repos/example/docs-project/pulls/42") return json(pr);
    return status(404);
  }
  return { fetch, state };
}
