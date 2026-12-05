import { Router } from "express";
import { parseTimeZone } from "../wrap/analytics.js";
import { parseLookup, computeWindow } from "../wrap/window.js";

const send = (res, status, error) => {
  if (error.retryAt) res.set("Retry-After", String(Math.max(1, Math.ceil((Date.parse(error.retryAt) - Date.now()) / 1000))));
  return res.status(status).json({ error });
};

// perIp runs first, before validation or any cache work; the global GitHub budget is spent only on cache misses.
export function wrapRouter({ config, clock, getWrap, limiters }) {
  const router = Router();
  router.get("/api/wrap", async (req, res, next) => {
    res.set("Cache-Control", "no-store");
    try {
      const hit = await limiters.perIp.hit(req.ip);
      if (!hit.ok) return send(res, 429, { code: "RATE_LIMITED", message: "Too many requests. Please try again shortly.", retryAt: hit.retryAt });
      const parsed = parseLookup(req.query, config.releasedYears);
      if (parsed.error) return send(res, 400, parsed.error);
      const { username, year } = parsed.value;
      const timeZone = parseTimeZone(req.query.tz);
      if (timeZone === false) return send(res, 400, { code: "INVALID_TIMEZONE", message: "Choose a valid time zone." });
      const now = new Date(clock());
      const out = await getWrap({ recap: req.query.view === "recap", timeZone, username, year, window: computeWindow(year, now), viewedAt: now.toISOString(), releasedYears: config.releasedYears, limit: () => limiters.global.hit("*") });
      return out.status === 200 ? res.json(out.body) : send(res, out.status, out.body.error);
    } catch (err) {
      next(err);
    }
  });
  return router;
}
