import { createHash } from "node:crypto";
import { expect, it, vi } from "vitest";
import { createApp } from "../src/app.js";

const web = "https://wrap.example.test";
const config = { frontendOrigins: [web], throttle: {},
  connected: { clientId: "app-id", clientSecret: "fixture-secret", callbackUrl: "https://api.example.test/api/github/callback",
    slug: "wrap", frontendOrigin: web, secure: true } };

it("binds single-use PKCE authorization to a cookie and expires or disconnects the owner session", async () => {
  let now = new Date("2026-11-28");
  const upstream = vi.fn(async (url, init) => {
    if (url.endsWith("access_token")) return Response.json({ access_token: "private-fixture", expires_in: 60 });
    expect(init.headers.authorization).toBe("Bearer private-fixture");
    return Response.json({ node_id: "U_me", login: "me", created_at: "2020-01-01T00:00:00Z" });
  });
  const server = createApp({ config, clock: () => now, fetch: upstream, getWrap: () => {} }).listen(0, "127.0.0.1");
  await new Promise((resolve, reject) => { server.once("listening", resolve); server.once("error", reject); });
  const request = (path, init) => fetch(`http://127.0.0.1:${server.address().port}/api/github/${path}`, { redirect: "manual", ...init });
  const start = async () => {
    const response = await request("start");
    const url = new URL(response.headers.get("location"));
    const cookie = response.headers.get("set-cookie");
    expect(cookie).toMatch(/HttpOnly.*Secure.*SameSite=Lax/);
    return { url, headers: { cookie: cookie.split(";")[0] }, callback: `callback?code=code&state=${url.searchParams.get("state")}` };
  };
  try {
    const flow = await start();
    expect((await request(flow.callback)).headers.get("location")).toBe(`${web}/?github=invalid`);
    expect(upstream).not.toHaveBeenCalled();
    const signed = await request(flow.callback, { headers: flow.headers });
    expect(signed.headers.get("location")).toBe(`${web}/?github=connected`);
    const verifier = upstream.mock.calls[0][1].body.get("code_verifier");
    expect(createHash("sha256").update(verifier).digest("base64url")).toBe(flow.url.searchParams.get("code_challenge"));
    const session = signed.headers.getSetCookie().find((value) => value.startsWith("wrap_session=")).split(";")[0];
    const status = await request("session", { headers: { cookie: session, origin: web } });
    expect(status.headers.get("cache-control")).toBe("no-store");
    expect(status.headers.get("access-control-allow-credentials")).toBe("true");
    expect(await status.json()).toMatchObject({ username: "me" });
    expect((await request(flow.callback, { headers: flow.headers })).headers.get("location")).toBe(`${web}/?github=invalid`);
    expect((await request("disconnect", { method: "POST", headers: { cookie: session, origin: "https://wrong.test" } })).status).toBe(403);
    expect((await request("disconnect", { method: "POST", headers: { cookie: session, origin: web } })).status).toBe(204);
    expect(await (await request("session", { headers: { cookie: session } })).json()).toMatchObject({ username: null });
    const expired = await start();
    now = new Date(+now + 301_000);
    expect((await request(expired.callback, { headers: expired.headers })).headers.get("location")).toBe(`${web}/?github=invalid`);
    expect(upstream).toHaveBeenCalledTimes(2);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
