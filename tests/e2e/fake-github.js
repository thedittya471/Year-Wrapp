// Fixture-backed upstream for browser tests. Behavior depends on the handle:
//   ghost*   -> missing user          acme*     -> organization
//   quiet-*  -> brand-new account     partial-* -> commits ok, search fails (partial coverage)
//   flaky-*  -> fails while state.outage is true, otherwise like the default
//   anything else -> builder commits plus a merged docs PR (mixed profile, two share options)
import { readFileSync } from "node:fs";

const sample = (n) => readFileSync(new URL(`../../apps/api/test/fixtures/github/${n}.json`, import.meta.url), "utf8");
const json = (b, init) => new Response(JSON.stringify(b), init);
const status = (s) => new Response("", { status: s });

export function createFakeGithub(state = { outage: false }) {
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
    const plain = state.outage && login.startsWith("flaky-") ? "outage" : null;

    if (u.pathname === "/graphql") {
      if (plain) return status(500);
      if (login.startsWith("ghost")) return json({ data: { repositoryOwner: null } });
      if (login.startsWith("acme")) return json({ data: { repositoryOwner: { __typename: "Organization", id: "O_1", login, url: "u" } } });
      const data = personalize(sample("profile"), login);
      if (login.startsWith("quiet-")) {
        Object.assign(data.repositoryOwner, { createdAt: "2026-11-10T00:00:00Z" });
        Object.assign(data.repositoryOwner.contributionsCollection, { commitContributionsByRepository: [], pullRequestContributionsByRepository: [] });
      }
      return json({ data });
    }
    if (plain) return status(500);
    if (/^\/users\/[^/]+\/repos$/.test(u.pathname)) return login.startsWith("quiet-") ? json([]) : json(personalize(sample("owned-repos"), login));
    if (u.pathname.endsWith("/commits")) {
      if (login.startsWith("quiet-")) return json([]);
      const commit = (sha, date, msg) => ({ sha, author: { node_id: id }, commit: { message: msg, author: { date } } });
      return json([commit("a1b2c3d", "2026-07-12T10:00:00Z", "Add map"), commit("d4e5f6a", "2026-08-20T10:00:00Z", "Add search")]);
    }
    const pr = { node_id: "PR_1", number: 42, html_url: "https://github.com/example/docs-project/pull/42", title: "Fix typo in install guide", state: "closed", draft: false,
      created_at: "2026-10-04T08:00:00Z", merged_at: "2026-10-11T12:00:00Z", closed_at: "2026-10-11T12:00:00Z", merged_by: { node_id: "U_maint" }, user: { node_id: id },
      base: { repo: { node_id: "R_mdocs", full_name: "example/docs-project", html_url: "https://github.com/example/docs-project", fork: false, private: false, default_branch: "main",
        created_at: "2021-01-01T00:00:00Z", license: { spdx_id: "Apache-2.0" }, owner: { node_id: "U_proj" } } } };
    if (u.pathname === "/search/issues") {
      if (login.startsWith("partial-")) return status(500);
      const q = u.searchParams.get("q");
      if (login.startsWith("quiet-") || q.includes("is:issue") || q.includes("reviewed-by:")) return json({ items: [] });
      return json({ items: [{ node_id: pr.node_id, title: pr.title, user: pr.user, repository_url: "https://api.github.com/repos/example/docs-project",
        pull_request: { url: "https://api.github.com/repos/example/docs-project/pulls/42" }, created_at: pr.created_at, html_url: pr.html_url }] });
    }
    if (u.pathname === "/repos/example/docs-project/pulls/42") return json(pr);
    return status(404);
  }
  return { fetch, state };
}
