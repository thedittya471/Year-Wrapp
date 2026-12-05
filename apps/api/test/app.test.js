import net from "node:net";
import { createServer } from "node:http";
import { describe, expect, it, vi } from "vitest";
import * as appModule from "../src/app.js";
import { loadConfig } from "../src/config.js";

const listen = (app) => new Promise((resolve) => { const s = app.listen(0, () => resolve(s)); });
const close = (s) => new Promise((resolve) => s.close(resolve));
const canBind = (port) => new Promise((resolve) => {
  const s = net.createServer().once("error", () => resolve(false)).listen(port, () => s.close(() => resolve(true)));
});

describe("health", () => {
  it("returns JSON and releases the port on close", async () => {
    const server = await listen(appModule.createApp({ collector: () => { throw new Error("must not be called"); } }));
    const { port } = server.address();
    const res = await fetch(`http://127.0.0.1:${port}/health`);
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toMatch(/json/);
    expect(await res.json()).toEqual({ status: "ok" });
    await close(server);
    expect(await canBind(port)).toBe(true);
  });
});

it("exposes a default HTTP handler for the Vercel Express entry point", async () => {
  expect(appModule.default).toBeTypeOf("function");
  const origin = "https://year-wrapp.vercel.app";
  vi.stubEnv("FRONTEND_ORIGIN", origin);
  vi.stubEnv("GITHUB_TOKEN", "test-token");
  vi.stubEnv("RELEASED_YEARS", "2026");
  vi.stubEnv("GITHUB_OAUTH_CLIENT_ID", "old-client");
  vi.stubEnv("GITHUB_OAUTH_CLIENT_SECRET", "old-secret");
  vi.stubEnv("GITHUB_OAUTH_CALLBACK_URL", "https://api.example.com/api/github/callback");
  vi.stubEnv("WRAP_SESSION_KEY", "a".repeat(64));
  let server;
  try {
    server = await listen(createServer(appModule.default));
    const base = `http://127.0.0.1:${server.address().port}`;
    const health = await fetch(`${base}/health`);
    expect(health.status).toBe(200);
    expect(await health.json()).toEqual({ status: "ok" });
    const wrap = await fetch(`${base}/api/wrap?username=%21`, { headers: { Origin: origin } });
    expect(wrap.status).toBe(400);
    expect(wrap.headers.get("access-control-allow-origin")).toBe(origin);
    for (const path of ["/api/github/connect", "/api/github/callback", "/api/github/session", "/api/me/wrap"]) {
      const retired = await fetch(base + path, { headers: { Origin: origin }, redirect: "manual" });
      expect(retired.status, path).toBe(404);
      expect(retired.headers.get("access-control-allow-credentials")).toBeNull();
    }
    expect((await fetch(base + "/api/github/disconnect", { method: "POST" })).status).toBe(404);
  } finally {
    if (server) await close(server);
    vi.unstubAllEnvs();
  }
});

describe("loadConfig", () => {
  const good = { PORT: "4000", FRONTEND_ORIGIN: "http://localhost:3000", GITHUB_TOKEN: "secret-token" };
  it("reads valid settings", () => {
    expect(loadConfig(good)).toMatchObject({ port: 4000, frontendOrigins: ["http://localhost:3000"], githubToken: "secret-token", releasedYears: [2026] });
    expect(loadConfig({ ...good, FRONTEND_ORIGIN: "https://a.com, http://localhost:3000" }).frontendOrigins).toEqual(["https://a.com", "http://localhost:3000"]);
    expect(loadConfig({ ...good, PORT: undefined }).port).toBe(3001);
  });
  it("never throws on missing or bad settings", () => {
    expect(() => loadConfig({})).not.toThrow();
    expect(loadConfig({ ...good, PORT: "abc" }).port).toBe(3001);
    expect(loadConfig({ ...good, FRONTEND_ORIGIN: "https://a.com/" }).frontendOrigins).toEqual(["https://a.com"]);
    expect(loadConfig({ ...good, RELEASED_YEARS: "2999" }).releasedYears).toHaveLength(1);    const uri = "mongodb://wrap:pw@mongo:27017/wrap?authSource=admin";
    expect(loadConfig({ ...good, MONGODB_URI: uri }).mongodbUri).toBe(uri);
    expect(loadConfig({ ...good, MONGODB_URI: "postgres://x" }).mongodbUri).toBeNull();
    expect(loadConfig({ ...good, MONGODB_URI: "not a url" }).mongodbUri).toBeNull();
  });
});
