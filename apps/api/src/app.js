import express from "express";
import { loadConfig } from "./config.js";
import { createGithubClient } from "./github/client.js";
import { wrapRouter } from "./routes/wrap.js";
import { createCache, createLimiter } from "./wrap/cache.js";
import { createProfileStats } from "./wrap/profile-stats.js";
import { createWrapService } from "./wrap/service.js";

// deps = { config, clock, fetch, getWrap, log, profileStats } so tests can supply fakes.
// With config but no getWrap, the real service is built on config.githubToken and (injectable) fetch.
export function createApp(deps = {}) {
  const app = express();
  app.disable("x-powered-by");
  app.set("trust proxy", deps.config?.trustProxy ?? false);
  app.get("/health", (req, res) => res.json({ status: "ok" }));
  if (!deps.config) return app;

  const { config } = deps;
  const log = deps.log ?? ((event) => console.log(JSON.stringify(event)));
  const clock = deps.clock ?? (() => new Date());
  const ms = () => clock().getTime();

  app.use((req, res, next) => {
    const origin = req.get("origin");
    res.vary("Origin");
    if (origin && config.frontendOrigins.includes(origin)) {
      res.set({ "Access-Control-Allow-Origin": origin, "Access-Control-Allow-Methods": "GET", "Access-Control-Max-Age": "600" });
    }
    return req.method === "OPTIONS" ? res.sendStatus(204) : next();
  });

  const getWrap = deps.getWrap ?? createWrapService({
    github: createGithubClient({ token: config.githubToken, fetch: deps.fetch, clock: ms, limits: config.github }),
    cache: createCache({ max: config.cache.max, clock: ms }), config, log,
  }).getWrap;
  const limiters = {
    perIp: createLimiter({ limit: config.throttle.perIpPerMinute, clock: ms }),
    global: createLimiter({ limit: config.throttle.globalPerMinute, clock: ms }),
  };
  let profileStats = deps.profileStats;
  if (!profileStats && config.mongoUri) {
    try {
      profileStats = createProfileStats(config.mongoUri, { clock: ms });
    } catch {
      log({ event: "profile_stats_unavailable", operation: "configure" });
    }
  }
  app.use(wrapRouter({ config, clock, getWrap, limiters, profileStats, log }));
  app.use((err, req, res, next) => { // eslint-disable-line no-unused-vars
    console.error("unhandled error", err.name);
    res.status(500).json({ error: { code: "INTERNAL_ERROR", message: "Something went wrong." } });
  });
  return app;
}

// Vercel discovers this module directly and invokes its default HTTP handler.
let deployedApp;
export default function handleRequest(req, res) {
  deployedApp ??= createApp({ config: loadConfig() });
  return deployedApp(req, res);
}
