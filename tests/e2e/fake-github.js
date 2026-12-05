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

function summaryDays(year, login) {
  if (login.startsWith("quiet-")) return [];
  if (year === "2025") return [["2025-11-02", 2], ["2025-11-03", 1], ["2025-12-31", 1]];
  return [[`${year}-09-09`, 3], [`${year}-09-10`, 2], [`${year}-09-11`, 1],
    [`${year}-09-16`, 4], [`${year}-10-08`, 1], [`${year}-12-31`, 100]];
}

export function createFakeGithub(state = { outage: false }, demoDate = "") {
  let lastLogin = "meera-builds"; // requests such as a PR detail carry no login: assume the one looked up just before
  const loginOf = (u, init) => {
    if (u.pathname === "/graphql") {
      const { variables } = JSON.parse(init.body);
      return variables.login ?? variables.author?.id?.replace(/^U_/, "");
    }
    const m = /^\/users\/([^/]+)\/repos$/.exec(u.pathname);
    if (m) return decodeURIComponent(m[1]);
    const q = u.searchParams.get("q") ?? "";
    return u.searchParams.get("author") ?? /(?:author|reviewed-by):(\S+)/.exec(q)?.[1];
  };
  const personalize = (text, login) => JSON.parse(text.replaceAll("U_meera", `U_${login}`).replaceAll("meera-builds", login));

  async function fetch(url, init = {}) {
    const u = new URL(url);
    if (u.origin === "https://github.com") {
      if (init.headers.authorization) throw new Error("Public calendar must not receive the API token");
      const login = u.pathname.split("/")[2];
      const from = u.searchParams.get("from");
      const to = u.searchParams.get("to");
      if (login.startsWith("fallback-")) return new Response("<html>Calendar unavailable</html>");
      const counts = new Map(summaryDays(from.slice(0, 4), login));
      const cells = [];
      for (let at = Date.parse(from); at <= Date.parse(to); at += 86_400_000) {
        const date = new Date(at).toISOString().slice(0, 10);
        const value = counts.get(date) ?? 0;
        const id = `contribution-day-component-${date}`;
        cells.push(`<td data-date="${date}" id="${id}"></td><tool-tip for="${id}">${value || "No"} contribution${value === 1 ? "" : "s"} on day.</tool-tip>`);
      }
      return new Response(cells.join(""));
    }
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
    const profileData = () => {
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
      return data;
    };
    const restCommits = () => {
      if (login.startsWith("quiet-")) return [];
      const commit = (sha, date, msg) => ({ sha, author: { node_id: id }, commit: { message: msg, author: { date } } });
      if (/^meera-(desktop|mobile)$/.test(login)) {
        return Array.from({ length: 50 }, (_, i) => commit(`refactor-${i}`, "2026-07-12T10:00:00Z", i < 30 ? "Refactor the map" : "Add a map marker"));
      }
      if (octoberRun || login === "october-builder") {
        const commits = Array.from({ length: 16 }, (_, i) => {
          const day = String(i + 4).padStart(2, "0");
          return commit(`oct${day}`, `2026-10-${day}T10:00:00Z`, `Update docs example ${i + 1}`);
        });
        if (login.startsWith("great-")) commits.push(commit("nov07", "2026-11-07T10:00:00Z", "Update installation guide"));
        return commits;
      }
      const timeline = {
        "week-by-week": ["07-12", "07-20", "08-03", "08-17"],
        "one-frame": ["07-12", "07-13", "07-14", "07-15", "07-16", "07-17", "07-18", "07-20"],
        comeback: ["07-12", "09-10"],
        "one-commit": ["07-12"],
      }[login];
      if (timeline) return timeline.map((date, i) => commit(`demo${i}`, `2026-${date}T10:00:00Z`, `Improve campus map ${i + 1}`));
      if (login === "side-quests") return [commit("side1", "2026-09-15T10:00:00Z", "Build the side project")];
      return [commit("a1b2c3d", "2026-07-12T10:00:00Z", "Add map"), commit("d4e5f6a", "2026-08-20T10:00:00Z", "Add search")];
    };
    const plain = state.outage && login.startsWith("flaky-") ? "outage" : null;

    if (u.pathname === "/graphql") {
      if (plain) return status(500);
      if (login.startsWith("ghost")) return json({ data: { repositoryOwner: null } });
      if (login.startsWith("acme")) return json({ data: { repositoryOwner: { __typename: "Organization", id: "O_1", login, url: "u" } } });
      const { query, variables } = JSON.parse(init.body);
      if (query.includes("query WrapMerges")) {
        return json({ data: { authored: { issueCount: 0 }, merges: { issueCount: 0, nodes: [], pageInfo: { hasNextPage: false } } } });
      }
      if (query.includes("query WrapLanguages")) {
        if (variables.after !== "languages-next") throw new Error("Unexpected language cursor");
        return json({ data: { node: { isPrivate: false, languages: {
          edges: [{ node: { name: "Ruby" }, size: 5 }],
          pageInfo: { hasNextPage: false },
        } } } });
      }
      if (query.includes("query WrapRecap")) {
        const { from, after, calendar } = variables;
        const year = from.slice(0, 4);
        const end = variables.to.slice(0, 10);
        const contributionDays = summaryDays(year, login)
          .filter(([date]) => date <= end)
          .map(([date, contributionCount]) => ({ date, contributionCount }));
        const edges = Object.entries({ TypeScript: 50, JavaScript: 15, HTML: 10, CSS: 8, Shell: 7 })
          .map(([name, size]) => ({ node: { name }, size }));
        return json({ data: { repositoryOwner: {
          __typename: "User", id, login, name: "Meera Builds", avatarUrl: "https://avatars.githubusercontent.com/u/1?v=4",
          createdAt: "2024-01-01T00:00:00Z",
          ...(calendar && { contributionsCollection: { contributionCalendar: { weeks: [{ contributionDays: contributionDays.slice(0, 2) }] } } }),
          repositories: {
            nodes: after
              ? [
                  { id: "second-repo", isFork: false, createdAt: "2025-01-01T00:00:00Z", pushedAt: "2026-09-01T00:00:00Z", stargazerCount: 9, languages: { edges: [{ node: { name: "Python" }, size: 5 }], pageInfo: { hasNextPage: false } } },
                  // Untouched since 2023: its stars count, its languages must not.
                  { id: "old-repo", isFork: false, createdAt: "2020-01-01T00:00:00Z", pushedAt: "2023-06-03T00:00:00Z", stargazerCount: 4, languages: { edges: [{ node: { name: "Haskell" }, size: 100000 }], pageInfo: { hasNextPage: false } } },
                  { id: "fork", isFork: true, stargazerCount: 4, languages: { edges: [{ node: { name: "Java" }, size: 1000 }], pageInfo: { hasNextPage: false } } },
                ]
              : [{ id: "first-repo", isFork: false, createdAt: "2025-01-01T00:00:00Z", pushedAt: "2026-09-01T00:00:00Z", stargazerCount: 23, languages: { edges, pageInfo: { hasNextPage: true, endCursor: "languages-next" } } }],
            pageInfo: { hasNextPage: !after, endCursor: after ? null : "repos-next" },
          },
        } } });
      }
      if (query.includes("query WrapArchetype")) { // all five split profile queries read from one combined answer
        const owner = profileData().repositoryOwner;
        const none = { totalCount: 0, nodes: [] };
        const list = (nodes) => ({ totalCount: nodes.length, nodes });
        const docs = { id: "R_mdocs", nameWithOwner: "example/docs-project", url: "https://github.com/example/docs-project", isFork: false, isPrivate: false,
          createdAt: "2021-01-01T00:00:00Z", primaryLanguage: null, owner: { id: "U_proj" } };
        const open = ["first-pr", "october-first-pr", "december-closer", "closed-pr"].includes(login);
        const [created, merged] = login === "sept-upstream" ? ["2026-08-04T08:00:00Z", "2026-08-11T12:00:00Z"] : ["2026-10-04T08:00:00Z", "2026-10-11T12:00:00Z"];
        const pullRequests = noPr ? none : list([{ pullRequest: { id: "PR_1", title: "Fix typo in install guide", url: "https://github.com/example/docs-project/pull/42",
          createdAt: created, mergedAt: open ? null : merged, repository: docs } }]);
        const reviews = list((login === "lights-on" ? ["07-14", "08-18", "09-22"] : login === "review-buddy" ? ["08-18"] : [])
          .map((date, i) => ({ occurredAt: `2026-${date}T10:00:00Z`, pullRequestReview: { id: `RV_${i}` }, repository: docs })));
        const issues = list(login === "issue-scout" ? [{ occurredAt: "2026-08-05T10:00:00Z", issue: { id: "ISSUE_1", repository: docs } }] : []);
        const commitCount = restCommits().length;
        return json({ data: { repositoryOwner: { __typename: "User", id, login, createdAt: owner.createdAt,
          contributionsCollection: { hasAnyRestrictedContributions: false, pullRequestContributions: pullRequests, pullRequestReviewContributions: reviews, issueContributions: issues,
            commitContributionsByRepository: owner.contributionsCollection.commitContributionsByRepository
              .map(({ repository }) => ({ contributions: { totalCount: commitCount }, repository: { primaryLanguage: null, ...repository } })) },
          repositories: { totalCount: ownedRepos().length, nodes: ownedRepos().map((r) => ({ id: r.node_id, nameWithOwner: r.full_name, url: r.html_url,
            isFork: r.fork, isPrivate: r.private, createdAt: r.created_at, primaryLanguage: null, owner: { id: r.owner.node_id },
            pushedAt: r.pushed_at ?? r.created_at, updatedAt: r.pushed_at ?? r.created_at, isArchived: false, releases: none })) },
        } } });
      }
      if (query.includes("query WrapHistory")) {
        const nodes = restCommits().map((c) => ({ oid: c.sha, authoredDate: c.commit.author.date, message: c.commit.message, additions: 10, deletions: 2 }));
        const data = {};
        for (let i = 0; `r${i}` in variables; i++) {
          data[`r${i}`] = { defaultBranchRef: { target: { history: { nodes, pageInfo: { hasNextPage: false, endCursor: null } } } } };
        }
        return json({ data });
      }
      return json({ data: profileData() });
    }
    if (plain) return status(500);
    if (/^\/users\/[^/]+\/repos$/.test(u.pathname)) return json(ownedRepos());
    if (u.pathname.endsWith("/commits")) return json(restCommits());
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
