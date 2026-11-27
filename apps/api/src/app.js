import express from "express";

// deps is injected so tests can supply config and a fake collector.
export function createApp(deps = {}) {
  const app = express();
  app.disable("x-powered-by");
  app.locals.deps = deps;
  app.get("/health", (req, res) => res.json({ status: "ok" }));
  return app;
}
