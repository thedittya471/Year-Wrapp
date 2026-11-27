import express from "express";
import { wrapRouter } from "./routes/wrap.js";

// deps = { config, clock, getWrap } is injected so tests can supply fakes.
export function createApp(deps = {}) {
  const app = express();
  app.disable("x-powered-by");
  app.get("/health", (req, res) => res.json({ status: "ok" }));
  if (deps.config) app.use(wrapRouter(deps));
  return app;
}
