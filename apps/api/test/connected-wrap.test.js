import { once } from "node:events";
import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { loadConfig } from "../src/config.js";

const fixture = (name) => JSON.parse(readFileSync(new URL(`./fixtures/github/${name}.json`, import.meta.url)));
const origin = "http://localhost:3000";
const appEnv = {
  FRONTEND_ORIGIN: origin, GITHUB_TOKEN: "public-token",
  GITHUB_OAUTH_CLIENT_ID: "test-client", GITHUB_OAUTH_CLIENT_SECRET: "test-secret",
  GITHUB_OAUTH_CALLBACK_URL: "http://localhost:3001/api/github/callback", WRAP_SESSION_KEY: "a".repeat(64),
};
const commit = (sha, message) => ({
  sha, commit: { message, author: { date: "2026-03-02T14:00:00Z" } }, author: { node_id: "U_meera" },
});

it("binds connected data to the GitHub account, combines activity, and keeps the public response separate", async () => {
  const config = loadConfig(appEnv);
  config.github = { ...config.github, maxPages: 1 };
  const owner = { node_id: "U_meera", login: "meera-builds" };
  const privateRepo = {
    node_id: "R_private", owner: { node_id: "ORG_team" }, full_name: "team-example/secret-project",
    html_url: "https://github.com/team-example/secret-project", private: true, visibility: "private",
    default_branch: "main", created_at: "2024-01-01T00:00:00Z", pushed_at: "2026-03-02T14:00:00Z",
  };
  const pr = {
    number: 12, node_id: "PR_private", title: "Private feature",
    user: owner, repository_url: "https://api.github.com/repos/team-example/secret-project",
    html_url: privateRepo.html_url + "/pull/12", created_at: "2025-12-29T14:00:00Z",
    pull_request: { url: "https://api.github.com/repos/team-example/secret-project/pulls/12", merged_at: "2026-03-02T15:00:00Z" },
    draft: false, state: "closed",
  };
  const publicRepo = { ...privateRepo, node_id: "R_public_org", full_name: "team-example/public-project",
    html_url: "https://github.com/team-example/public-project", private: false, visibility: "public" };
  let revoked = false;
  let repoAccessRemoved = false;
  let privateCommitNextPage = false;
  let privateCommitPageFailure = false;
  let scopes = "read:org,repo";
  const app = createApp({ config, clock: () => new Date("2026-11-03T00:00:00Z"), log: () => {},
    fetch: async (input, init) => {
      const url = new URL(input);
      const path = url.pathname;
      if (path === "/login/oauth/access_token") {
        expect(new URLSearchParams(init.body).get("code_verifier")).toBeTruthy();
        return Response.json({ access_token: "user-token", scope: scopes });
      }
      const userToken = init.headers.authorization === "Bearer user-token";
      if (path === "/user") return revoked ? new Response(null, { status: 401 }) : Response.json(owner);
      if (path === "/user/repos" && userToken) {
        expect(url.searchParams.get("affiliation")).toBe("owner,collaborator,organization_member");
        return Response.json(repoAccessRemoved ? [publicRepo] : [privateRepo, publicRepo]);
      }
      if (path === "/user/orgs" && userToken) return Response.json([{ login: "team-example" }]);
      if (path === "/graphql" && !userToken) return Response.json({ data: fixture("profile") });
      if (path === "/users/meera-builds/repos" && !userToken) return Response.json(fixture("owned-repos"));
      if (path.endsWith("/commits")) {
        expect(userToken).toBe(path.includes("secret-project"));
        if (userToken && url.searchParams.get("page") === "2") {
          return privateCommitPageFailure ? new Response(null, { status: 503 }) : Response.json([commit("second-sha", "Second private commit")]);
        }
        const init = userToken && privateCommitNextPage
          ? { headers: { link: `<https://api.github.com${path}?page=2>; rel="next"` } } : undefined;
        return Response.json([commit("test-sha", userToken ? "Private commit message" : "Public commit message")], init);
      }
      if (path === "/search/issues") {
        const query = url.searchParams.get("q");
        if (!userToken) {
          expect(query).toMatch(/ is:public$/);
          return Response.json({ items: [] });
        }
        expect(query).toMatch(/ -is:public$/);
        if (query.includes("is:issue")) return Response.json({ items: [] });
        expect(query).toContain("is:pull-request");
        if (query.includes("reviewed-by:")) return Response.json({ items: [
          { ...pr, number: 13, title: "Team PR", user: { node_id: "U_other" } },
          { ...pr, repository_url: "https://api.github.com/repos/elsewhere/unconnected", number: 99, user: { node_id: "U_other" } },
        ] });
        return Response.json({ items: query.includes("is:merged") ? [pr] : [] });
      }
      if (path.endsWith("/pulls/13/reviews") && userToken) return Response.json([
        { node_id: "RV_private", user: owner, state: "APPROVED", submitted_at: "2026-03-02T16:00:00Z", html_url: privateRepo.html_url + "/pull/13#pullrequestreview-1" },
        { node_id: "RV_other", user: { node_id: "U_other" }, state: "APPROVED", submitted_at: "2026-03-02T16:00:00Z" },
      ]);
      expect(path).not.toContain("unconnected");
      if (path.endsWith("/releases")) return Response.json([]);
      return new Response(null, { status: 404 });
    },
  });
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  const base = `http://127.0.0.1:${server.address().port}`;
  const request = (path, init) => fetch(base + path, { redirect: "manual", ...init });
  try {
    expect((await request("/api/me/wrap")).status).toBe(401);
    const login = await request("/api/github/connect");
    expect(login.status).toBe(302);
    const authorization = new URL(login.headers.get("location"));
    expect(authorization.searchParams.get("code_challenge_method")).toBe("S256");
    expect(authorization.searchParams.get("scope")).toBe("repo read:org");
    const state = authorization.searchParams.get("state");
    const pendingCookie = login.headers.get("set-cookie").split(";")[0];
    expect((await request("/api/github/callback?code=test&state=wrong", { headers: { cookie: pendingCookie } })).headers.get("location")).toBe(origin + "/?github=error");
    scopes = "read:org";
    const missingGrant = await request(`/api/github/callback?code=test&state=${state}`, { headers: { cookie: pendingCookie } });
    expect(missingGrant.headers.get("location")).toBe(origin + "/?github=permissions");
    scopes = "read:org,repo";
    const callback = await request(`/api/github/callback?code=test&state=${state}`, { headers: { cookie: pendingCookie } });
    expect(callback.headers.get("location")).toBe(origin + "/?github=connected");
    const sessionCookie = callback.headers.getSetCookie().find((cookie) => cookie.startsWith("wrap_oauth_session=")).split(";")[0];
    expect(sessionCookie).not.toContain("user-token");

    const changedFirstByte = sessionCookie.replace(/=(.)/, (_match, first) => `=${first === "a" ? "b" : "a"}`);
    expect((await request("/api/me/wrap", { headers: { cookie: changedFirstByte } })).status).toBe(401);
    const connected = await request("/api/me/wrap?username=someone-else&year=2026", { headers: { cookie: sessionCookie, origin } });
    expect(connected.status).toBe(200);
    expect(connected.headers.get("cache-control")).toBe("private, no-store");
    expect(connected.headers.get("access-control-allow-credentials")).toBe("true");
    const recap = await connected.json();
    expect(recap.wrap).toMatchObject({
      username: "meera-builds", activity: { counts: { commit_authored: 3, pr_merged: 1, review_submitted: 1 }, activeDays: 2 },
      coverage: { state: "complete" },
    });
    expect(recap.wrap.activity.counts.pr_opened).toBeUndefined();
    expect(JSON.stringify(recap.wrap)).toContain("team-example/secret-project");
    expect(recap.shareWrap.activity.counts.commit_authored).toBe(2);
    expect(JSON.stringify(recap.shareWrap)).not.toMatch(/secret-project|Private commit message/);

    const publicWrap = await request("/api/wrap?username=meera-builds", { headers: { cookie: sessionCookie } });
    expect(publicWrap.status).toBe(200);
    expect(await publicWrap.text()).not.toMatch(/secret-project|Private commit message/);
    expect((await request("/api/github/disconnect", { method: "POST", headers: { cookie: sessionCookie, origin: "https://other.example" } })).status).toBe(403);
    privateCommitNextPage = true;
    const paged = await request("/api/me/wrap", { headers: { cookie: sessionCookie } });
    expect(paged.status).toBe(200);
    expect(await paged.json()).toMatchObject({
      wrap: { coverage: { state: "complete" }, activity: { counts: { commit_authored: 4 } } },
    });
    privateCommitPageFailure = true;
    const interrupted = await request("/api/me/wrap", { headers: { cookie: sessionCookie } });
    expect(interrupted.status).toBe(503);
    expect(await interrupted.json()).toEqual({ error: { code: "UPSTREAM_UNAVAILABLE", message: expect.any(String) } });
    repoAccessRemoved = true;
    const withoutRepoAccess = await request("/api/me/wrap", { headers: { cookie: sessionCookie } });
    expect(await withoutRepoAccess.json()).toMatchObject({ wrap: { activity: { counts: { commit_authored: 2 } } } });
    revoked = true;
    expect((await request("/api/me/wrap", { headers: { cookie: sessionCookie } })).status).toBe(401);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
