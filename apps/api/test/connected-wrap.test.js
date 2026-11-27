import { expect, it, vi } from "vitest";
import { createApp } from "../src/app.js";

const web = "http://localhost:3000";
const config = {
  frontendOrigins: [web], releasedYears: [2026], throttle: { perIpPerMinute: 30, globalPerMinute: 100 },
  github: { maxRequests: 60, maxPages: 5, deadlineMs: 8000, requestTimeoutMs: 1000 }, cache: { max: 10 },
  githubToken: "public-token",
  connected: { clientId: "fixture-id", clientSecret: "fixture-secret", callbackUrl: "http://localhost:3001/api/github/callback",
    slug: "wrap", frontendOrigin: web, secure: false },
};

it("scopes selected-repo history to the session and rechecks installations on every request", async () => {
  let removed = false;
  const repo = (login) => ({ node_id: `R_${login}`, owner: { node_id: `U_${login}` }, visibility: "private", full_name: `${login}/private-${login}`,
    html_url: `https://github.com/${login}/private-${login}`, created_at: "2024-01-01T00:00:00Z", default_branch: "main" });
  const upstream = vi.fn(async (url, init) => {
    const path = new URL(url).pathname;
    const token = init.headers.authorization?.slice(7);
    if (path === "/login/oauth/access_token") return Response.json({ access_token: init.body.get("code") });
    if (path === "/user") return Response.json({ login: token, node_id: `U_${token}`, created_at: "2020-01-01T00:00:00Z" });
    if (token === "public-token") return new Response("", { status: 503 });
    if (path === "/user/installations") return Response.json({ installations: [{ id: token === "me" ? 1 : 2 }] });
    if (path === `/user/installations/${token === "me" ? 1 : 2}/repositories`) {
      return Response.json({ repositories: removed && token === "me" ? [] : [repo(token)] });
    }
    if (path === `/repos/${token}/private-${token}/commits`) {
      return Response.json([1, 2].map((day) => ({ sha: String(day), author: { node_id: `U_${token}` },
        commit: { message: `Private commit ${day}`, author: { date: `2026-10-0${day}T03:00:00Z` } } })));
    }
    if (path === "/search/issues") {
      expect(new URL(url).searchParams.get("q")).toContain(`repo:${token}/private-${token}`);
      return Response.json({ items: [] });
    }
    throw new Error("Unexpected GitHub call");
  });
  const server = createApp({ config, clock: () => new Date("2026-11-28"), fetch: upstream,
    getWrap: () => ({ status: 200, body: { username: "me", scope: "public" } }) }).listen(0, "127.0.0.1");
  await new Promise((resolve, reject) => { server.once("listening", resolve); server.once("error", reject); });
  const request = (path, cookie) => fetch(`http://127.0.0.1:${server.address().port}${path}`, {
    redirect: "manual", headers: { origin: web, ...(cookie && { cookie }) },
  });
  const signIn = async (login) => {
    const start = await request("/api/github/start");
    const state = new URL(start.headers.get("location")).searchParams.get("state");
    const auth = await request(`/api/github/callback?code=${login}&state=${state}`, start.headers.get("set-cookie").split(";")[0]);
    return auth.headers.getSetCookie().find((value) => value.startsWith("wrap_session=")).split(";")[0];
  };
  try {
    expect((await request("/api/github/wrap")).status).toBe(401);
    const me = await signIn("me");
    const other = await signIn("other");
    expect((await request("/api/github/wrap?username=other", me)).status).toBe(400);
    const lookup = async (session) => {
      const response = await request("/api/github/wrap", session);
      expect(response.status).toBe(200);
      expect(response.headers.get("cache-control")).toBe("no-store");
      return response.json();
    };
    const own = await lookup(me);
    expect(own).toMatchObject({ username: "me", scope: "connected", authorizedRepoCount: 1, cards: [], activity: { counts: { commit_authored: 2 } } });
    expect(JSON.stringify(own)).toContain("me/private-me");
    expect(JSON.stringify(await lookup(other))).not.toContain("me/private-me");
    expect(await (await request("/api/wrap?username=me", me)).json()).toEqual({ username: "me", scope: "public" });
    removed = true;
    const refreshed = await lookup(me);
    expect(refreshed.authorizedRepoCount).toBe(0);
    expect(JSON.stringify(refreshed)).not.toContain("me/private-me");
    expect(upstream.mock.calls.some(([url]) => String(url).includes("unselected"))).toBe(false);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
