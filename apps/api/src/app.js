import express from "express";
import { loadConfig } from "./config.js";
import { createGithubClient } from "./github/client.js";
import { createPartyStore } from "./party/store.js";
import { partyRouter } from "./routes/party.js";
import { wrapRouter } from "./routes/wrap.js";
import { createMongoStore } from "./stores.js";
import { createLimiter, createMemoryStore } from "./wrap/cache.js";
import { createWrapService } from "./wrap/service.js";

// deps = { config, clock, fetch, getWrap, log, mongo } so tests can supply fakes.
// With config but no getWrap, the real service is built on config.githubToken and (injectable) fetch.
// mongo (a MongoDB Db) is optional; without it wraps are stored in process.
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
      res.set({
        "Access-Control-Allow-Origin": origin,
        "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
        "Access-Control-Allow-Headers": "Content-Type",
        "Access-Control-Max-Age": "600",
      });
    }
    return req.method === "OPTIONS" ? res.sendStatus(204) : next();
  });

  const log = deps.log ?? ((e) => console.log(JSON.stringify(e)));
  const getWrap = deps.getWrap ?? createWrapService({
    github: createGithubClient({ token: config.githubToken, fetch: deps.fetch, clock: ms, limits: config.github }),
    store: deps.mongo ? createMongoStore({ db: deps.mongo, clock: ms, log }) : createMemoryStore({ max: config.store.memoryMax, clock: ms }),
    config, log, clock: ms,
  }).getWrap;
  const limiters = {
    perIp: createLimiter({ limit: config.throttle.perIpPerMinute, clock: ms }),
    global: createLimiter({ limit: config.throttle.globalPerMinute, clock: ms }),
    partyPerIp: createLimiter({ limit: Math.max(240, config.throttle.perIpPerMinute * 8), clock: ms }),
    partyGlobal: createLimiter({ limit: Math.max(3000, config.throttle.globalPerMinute * 10), clock: ms }),
  };
  const partyStore = deps.partyStore ?? createPartyStore({ clock: ms });
  app.use(wrapRouter({ config, clock, getWrap, limiters }));
  app.use(partyRouter({ config, clock, getWrap, limiters, store: partyStore }));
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
