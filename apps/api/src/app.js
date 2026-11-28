import express from "express";
import { createGithubClient } from "./github/client.js";
import { connectedWrap } from "./routes/connected-wrap.js";
import { githubAuth } from "./routes/github-auth.js";
import { wrapRouter } from "./routes/wrap.js";
import { createCache, createLimiter } from "./wrap/cache.js";
import { createWrapService } from "./wrap/service.js";

// deps = { config, clock, fetch, getWrap, log } so tests can supply fakes.
// With config but no getWrap, the real service is built on config.githubToken and (injectable) fetch.
export function createApp(deps = {}) {
  const app = express();
  app.disable("x-powered-by");
  app.set("trust proxy", deps.config?.trustProxy ?? false);
  app.get("/health", (req, res) => res.json({ status: "ok" }));
  if (!deps.config) return app;

  const { config } = deps;
  const clock = deps.clock ?? (() => new Date());
  const ms = () => clock().getTime();

  app.use((req, res, next) => {
    const origin = req.get("origin");
    res.vary("Origin");
    if (origin && config.frontendOrigins.includes(origin)) {
      res.set({ "Access-Control-Allow-Origin": origin, Vary: "Origin", "Access-Control-Allow-Methods": "GET, POST", "Access-Control-Max-Age": "600" });
      if (!config.connected || config.connected.frontendOrigin === origin) res.set("Access-Control-Allow-Credentials", "true");
    }
    return req.method === "OPTIONS" ? res.sendStatus(204) : next();
  });

  if (config.connected) {
    const auth = githubAuth({ config: config.connected, clock: ms, fetch: deps.fetch });
    app.use("/api/github", auth.router);
    app.get("/api/github/wrap", connectedWrap({ auth, config, clock, fetch: deps.fetch }));
  } else {
    app.get("/api/github/session", (req, res) => res.set("Cache-Control", "no-store").json({ enabled: false, username: null }));
  }

  const getWrap = deps.getWrap ?? createWrapService({
    github: createGithubClient({ token: config.githubToken, fetch: deps.fetch, clock: ms, limits: config.github }),
    cache: createCache({ max: config.cache.max, clock: ms }), config, log: deps.log ?? ((e) => console.log(JSON.stringify(e))),
  }).getWrap;
  const limiters = {
    perIp: createLimiter({ limit: config.throttle.perIpPerMinute, clock: ms }),
    global: createLimiter({ limit: config.throttle.globalPerMinute, clock: ms }),
  };
  app.use(wrapRouter({ config, clock, getWrap, limiters }));
  app.use((err, req, res, next) => { // eslint-disable-line no-unused-vars
    console.error("unhandled error", err.name);
    res.status(500).json({ error: { code: "INTERNAL_ERROR", message: "Something went wrong." } });
  });
  return app;
}
